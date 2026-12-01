-- =====================================================================
-- DRAIIVE.ID  |  Migration 4: rental extension requests & staff helpers
-- =====================================================================

create table public.booking_extension_requests (
  id                 uuid primary key default gen_random_uuid(),
  booking_id         uuid not null references public.bookings (id) on delete restrict,
  customer_id        uuid not null references public.profiles (id) on delete restrict,
  current_end_date   date not null,
  requested_end_date date not null,
  additional_days    integer not null,
  estimated_extra    numeric(14,2) not null default 0,
  status             text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  customer_notes     text,
  admin_notes        text,
  reviewed_by        uuid references public.profiles (id) on delete set null,
  reviewed_at        timestamptz,
  created_at         timestamptz not null default now(),
  constraint ext_dates_valid check (requested_end_date > current_end_date and additional_days = requested_end_date - current_end_date)
);
create index booking_ext_booking_idx on public.booking_extension_requests (booking_id, created_at desc);
create index booking_ext_status_idx on public.booking_extension_requests (status);

create trigger booking_extension_requests_audit
  after insert or update on public.booking_extension_requests
  for each row execute function public.audit_row_change();

create trigger booking_extension_requests_no_delete
  before delete on public.booking_extension_requests
  for each row execute function public.block_destructive_change();

alter table public.booking_extension_requests enable row level security;
grant select on public.booking_extension_requests to authenticated;

create policy ext_customer_read on public.booking_extension_requests for select to authenticated
  using (customer_id = auth.uid());
create policy ext_staff_read on public.booking_extension_requests for select to authenticated
  using (public.has_perm('bookings'));

-- Customer requests an extension on their confirmed or active booking.
create or replace function public.request_booking_extension(
  p_booking uuid, p_new_end date, p_notes text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_extra_days integer;
  v_old_price record;
  v_new_price record;
  v_diff numeric;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into b from public.bookings where id = p_booking and customer_id = auth.uid();
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('confirmed', 'active') then
    raise exception 'Extensions can only be requested for confirmed or active rentals';
  end if;
  if p_new_end is null or p_new_end <= b.end_date then
    raise exception 'New return date must be after the current return date';
  end if;
  v_extra_days := p_new_end - b.end_date;
  if b.rental_days + v_extra_days > 180 then
    raise exception 'Total rental length cannot exceed 180 days';
  end if;

  if exists (
    select 1 from public.bookings other
     where other.motorcycle_id = b.motorcycle_id
       and other.id <> b.id
       and other.status in ('approved', 'confirmed', 'active')
       and daterange(other.start_date, other.end_date, '[)') && daterange(b.end_date, p_new_end, '[)')
  ) then
    raise exception 'This motorcycle is already booked during the requested extension period' using errcode = '23P01';
  end if;

  select * into v_old_price from public.calc_rental_price(b.motorcycle_id, b.rental_days);
  select * into v_new_price from public.calc_rental_price(b.motorcycle_id, b.rental_days + v_extra_days);
  v_diff := greatest(v_new_price.subtotal - b.subtotal, 0);

  insert into public.booking_extension_requests (
    booking_id, customer_id, current_end_date, requested_end_date, additional_days, estimated_extra, customer_notes
  ) values (
    b.id, auth.uid(), b.end_date, p_new_end, v_extra_days, v_diff, nullif(trim(p_notes), '')
  ) returning id into v_id;

  perform public.notify_admins(
    'Rental extension requested',
    b.booking_reference || ' requested extension to ' || p_new_end || ' (+' || v_extra_days || ' days).',
    'extension_request', '/admin/bookings/' || b.id, v_id
  );
  return v_id;
end $$;

-- Admin/staff approves or rejects an extension request atomically.
create or replace function public.review_booking_extension(
  p_request uuid, p_approve boolean, p_notes text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  req public.booking_extension_requests;
  b public.bookings;
  v_new_days integer;
  v_new_price record;
begin
  perform public.require_perm('bookings');
  select * into req from public.booking_extension_requests where id = p_request for update;
  if not found then raise exception 'Extension request not found'; end if;
  if req.status <> 'pending' then raise exception 'Extension request has already been reviewed'; end if;

  select * into b from public.bookings where id = req.booking_id for update;
  if not found then raise exception 'Booking not found'; end if;

  if p_approve then
    v_new_days := req.requested_end_date - b.start_date;
    select * into v_new_price from public.calc_rental_price(b.motorcycle_id, v_new_days);
    begin
      update public.bookings
         set end_date = req.requested_end_date,
             rental_days = v_new_days,
             daily_rate = v_new_price.daily_rate,
             subtotal = v_new_price.subtotal,
             total_price = v_new_price.subtotal + b.deposit_amount
       where id = b.id;
    exception when exclusion_violation then
      raise exception 'Cannot approve extension: dates overlap with another reservation' using errcode = '23P01';
    end;
    perform public.recalc_booking_payment(b.id);
    insert into public.booking_status_history (booking_id, old_status, new_status, changed_by, notes)
    values (b.id, b.status, b.status, auth.uid(), 'Rental extended to ' || req.requested_end_date);
  end if;

  update public.booking_extension_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         admin_notes = nullif(trim(p_notes), ''),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_request;

  perform public.notify_user(
    b.customer_id,
    case when p_approve then 'Extension approved' else 'Extension rejected' end,
    b.booking_reference || case when p_approve then ' extended until ' || req.requested_end_date || '.' else ' extension request was declined.' end,
    'extension_reviewed', '/my-bookings/' || b.id, req.id
  );
end $$;

grant execute on function
  public.request_booking_extension(uuid, date, text),
  public.review_booking_extension(uuid, boolean, text)
to authenticated;

-- Customer-safe views (expose bike display info for the customer's own bookings/complaints
-- without opening the underlying motorcycles table or leaking owner_id / admin_notes).
create or replace view public.customer_bookings as
select b.id, b.booking_reference, b.customer_id, b.motorcycle_id,
       b.start_date, b.end_date, b.pickup_location, b.return_location,
       b.rental_days, b.daily_rate, b.subtotal, b.deposit_amount, b.total_price,
       b.status, b.payment_status, b.customer_notes, b.cancellation_reason,
       b.expires_at, b.picked_up_at, b.returned_at, b.created_at,
       m.brand, m.model, m.year, m.category, m.engine_capacity, m.transmission,
       case when b.status in ('confirmed', 'active', 'completed') then m.plate_number else null end as plate_number,
       (select i.storage_path from public.motorcycle_images i
         where i.motorcycle_id = m.id order by i.is_primary desc, i.sort_order, i.created_at limit 1) as primary_image
  from public.bookings b
  join public.motorcycles m on m.id = b.motorcycle_id
 where b.customer_id = auth.uid();

create or replace view public.customer_complaints as
select c.id, c.motorcycle_id, c.booking_id, c.customer_id, c.category, c.severity,
       c.description, c.status, c.resolution_notes, c.created_at, c.updated_at,
       m.brand, m.model, b.booking_reference
  from public.complaints c
  join public.motorcycles m on m.id = c.motorcycle_id
  left join public.bookings b on b.id = c.booking_id
 where c.customer_id = auth.uid();

grant select on public.customer_bookings, public.customer_complaints to authenticated;

