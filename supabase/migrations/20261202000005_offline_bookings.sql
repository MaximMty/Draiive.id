-- =====================================================================
-- DRAIIVE.ID  |  Migration 5: offline / walk-in bookings (Admin, Staff & Owner)
-- Lets Admins/Staff (any bike) and Owners (their own bikes only) record
-- offline/walk-in bookings paid offline so dates are immediately locked by
-- the GiST exclusion constraint and double bookings are impossible.
-- =====================================================================

-- 1) Allow walk-in / offline bookings without a registered customer account
alter table public.bookings
  alter column customer_id drop not null,
  add column if not exists source text not null default 'online',
  add column if not exists offline_customer_name text,
  add column if not exists offline_customer_phone text,
  add column if not exists created_by uuid references public.profiles (id) on delete set null;

alter table public.bookings
  drop constraint if exists bookings_source_valid,
  add constraint bookings_source_valid check (source in ('online', 'offline_admin', 'offline_owner'));

alter table public.bookings
  drop constraint if exists booking_customer_present,
  add constraint booking_customer_present check (
    customer_id is not null
    or (offline_customer_name is not null and char_length(trim(offline_customer_name)) >= 2)
  );

-- 2) Update owner_rentals view to LEFT JOIN profiles (for walk-ins) and expose `source`
drop view if exists public.owner_rentals;
create view public.owner_rentals as
select b.id, b.booking_reference, b.motorcycle_id, m.owner_id,
       b.source,
       coalesce(
         nullif(split_part(p.full_name, ' ', 1), ''),
         nullif(split_part(b.offline_customer_name, ' ', 1), ''),
         'Offline renter'
       ) as customer_first_name,
       b.start_date, b.end_date, b.rental_days, b.status,
       b.payment_status,
       b.subtotal as gross_revenue,
       case when b.source = 'offline_owner' then 0::numeric(14,2)
            else public.commission_for(m.owner_id, b.subtotal, b.start_date) end as est_commission,
       case when b.source = 'offline_owner' then b.subtotal
            else b.subtotal - public.commission_for(m.owner_id, b.subtotal, b.start_date) end as est_owner_amount,
       b.created_at
  from public.bookings b
  join public.motorcycles m on m.id = b.motorcycle_id
  left join public.profiles p on p.id = b.customer_id
 where m.owner_id = auth.uid()
   and b.status in ('confirmed', 'active', 'completed');

grant select on public.owner_rentals to authenticated;

-- 3) Update _apply_booking_status so Draiive doesn't create a Draiive->Owner payout
--    for rentals the owner booked & collected directly offline (source = 'offline_owner').
create or replace function public._apply_booking_status(
  p_booking uuid, p_new public.booking_status, p_actor uuid, p_notes text
) returns void language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_bike public.motorcycles;
  v_gross numeric; v_commission numeric;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status = p_new then return; end if;
  if not public.booking_transition_allowed(b.status, p_new) then
    raise exception 'A % booking cannot become %', b.status, p_new;
  end if;
  select * into v_bike from public.motorcycles where id = b.motorcycle_id;

  update public.bookings set
      status = p_new,
      expires_at = case
        when p_new = 'approved' then now() + make_interval(hours => public.setting_numeric('booking.payment_window_hours', 24)::int)
        else null end,
      cancellation_reason = case when p_new in ('cancelled','rejected') then p_notes else cancellation_reason end,
      picked_up_at = case when p_new = 'active' then now() else picked_up_at end,
      returned_at  = case when p_new = 'completed' then now() else returned_at end
    where id = p_booking;

  insert into public.booking_status_history (booking_id, old_status, new_status, changed_by, notes)
  values (p_booking, b.status, p_new, p_actor, p_notes);

  -- Customer notifications (skipped automatically when customer_id is null for walk-in bookings)
  perform public.notify_user(b.customer_id,
    case p_new
      when 'approved'  then 'Booking approved'
      when 'rejected'  then 'Booking rejected'
      when 'confirmed' then 'Booking confirmed'
      when 'active'    then 'Rental started'
      when 'completed' then 'Rental completed'
      when 'cancelled' then 'Booking cancelled'
      else 'Booking expired' end,
    b.booking_reference || ' is now ' || upper(p_new::text) ||
      case when p_new = 'approved' then '. Please complete payment to confirm.' else '.' end ||
      case when p_notes is not null and p_new in ('rejected','cancelled') then ' Reason: ' || p_notes else '' end,
    'booking_' || p_new::text, '/my-bookings/' || b.id, b.id);

  -- Owner notifications
  if v_bike.owner_id is not null and p_new in ('confirmed','active','completed') then
    perform public.notify_user(v_bike.owner_id,
      case p_new when 'confirmed' then 'Your motorcycle was booked'
                 when 'active' then 'Rental started' else 'Rental finished' end,
      v_bike.brand || ' ' || v_bike.model || ' (' || v_bike.plate_number || '): ' ||
        b.start_date || ' → ' || b.end_date || '.',
      'owner_booking_' || p_new::text, '/owner/fleet/' || v_bike.id, b.id);
  end if;

  -- Owner payout on completion (Draiive-brokered rentals only; never for owner's own offline rentals)
  if p_new = 'completed' and v_bike.owner_id is not null and b.source <> 'offline_owner' then
    v_gross := b.subtotal;
    v_commission := public._commission_for(v_bike.owner_id, v_gross, b.start_date);
    insert into public.owner_payouts (owner_id, booking_id, gross_revenue, commission_amount, owner_amount)
    values (v_bike.owner_id, b.id, v_gross, v_commission, v_gross - v_commission)
    on conflict (booking_id) do nothing;
  end if;
end $$;

revoke all on function public._apply_booking_status(uuid, public.booking_status, uuid, text) from public, anon, authenticated;

-- 4) Create offline / walk-in booking atomically (Admin, Staff[bookings], or Owner for own bike)
create or replace function public.create_offline_booking(
  p_motorcycle_id  uuid,
  p_start          date,
  p_end            date,
  p_customer_name  text,
  p_customer_phone text default null,
  p_customer_id    uuid default null,
  p_pickup         text default 'Canggu (Draiive hub)',
  p_return         text default 'Canggu (Draiive hub)',
  p_custom_subtotal numeric default null,
  p_deposit_amount  numeric default null,
  p_paid_offline   boolean default true,
  p_payment_method public.payment_method default 'cash',
  p_payment_ref    text default null,
  p_mark_active    boolean default false,
  p_notes          text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_actor      uuid := auth.uid();
  v_role       public.user_role;
  v_bike       public.motorcycles;
  v_source     text;
  v_days       integer;
  v_calc       record;
  v_subtotal   numeric(14,2);
  v_deposit    numeric(14,2);
  v_total      numeric(14,2);
  v_daily_rate numeric(14,2);
  v_status     public.booking_status;
  v_pay_status public.booking_payment_status;
  v_id         uuid;
  v_ref        text;
  v_cust_name  text := nullif(trim(p_customer_name), '');
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  v_role := public.app_role();
  if v_role is null then raise exception 'Account is not active' using errcode = '42501'; end if;

  select * into v_bike from public.motorcycles where id = p_motorcycle_id;
  if not found then raise exception 'Motorcycle not found'; end if;
  if not v_bike.is_active then raise exception 'Cannot book an inactive motorcycle'; end if;

  -- Authorization: Admin/Staff(bookings) for any bike; Owner strictly for their own motorcycle.
  if public.has_perm('bookings') then
    v_source := 'offline_admin';
  elsif v_role = 'owner' and v_bike.owner_id = v_actor then
    v_source := 'offline_owner';
    p_customer_id := null; -- owners cannot link arbitrary customer accounts
  else
    raise exception 'Not authorized to record an offline booking for this motorcycle' using errcode = '42501';
  end if;

  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'Return date must be after pickup date';
  end if;
  v_days := p_end - p_start;
  if v_days > 180 then raise exception 'Rentals longer than 180 days require a custom agreement'; end if;

  if p_customer_id is null and (v_cust_name is null or char_length(v_cust_name) < 2) then
    raise exception 'Enter the renter''s name (at least 2 characters)';
  end if;

  if p_payment_method = 'online' then
    raise exception 'Offline bookings only support cash or bank transfer payments';
  end if;

  -- Serialise concurrent bookings on this motorcycle
  perform pg_advisory_xact_lock(hashtextextended(p_motorcycle_id::text, 0));

  select * into v_calc from public.calc_rental_price(p_motorcycle_id, v_days);
  v_subtotal := case
    when p_custom_subtotal is not null and p_custom_subtotal >= 0 then round(p_custom_subtotal, 2)
    else v_calc.subtotal
  end;
  v_deposit := case
    when p_deposit_amount is not null and p_deposit_amount >= 0 then round(p_deposit_amount, 2)
    when v_source = 'offline_owner' then 0
    else v_calc.deposit
  end;
  v_total := v_subtotal + v_deposit;
  v_daily_rate := round(v_subtotal / v_days, 2);
  v_status := case when p_mark_active then 'active'::public.booking_status else 'confirmed'::public.booking_status end;
  v_pay_status := case when p_paid_offline then 'paid'::public.booking_payment_status else 'unpaid'::public.booking_payment_status end;

  begin
    insert into public.bookings (
      customer_id, motorcycle_id, start_date, end_date,
      pickup_location, return_location,
      rental_days, daily_rate, subtotal, deposit_amount, total_price,
      status, payment_status, source,
      offline_customer_name, offline_customer_phone,
      customer_notes, created_by, picked_up_at
    ) values (
      p_customer_id, p_motorcycle_id, p_start, p_end,
      coalesce(nullif(trim(p_pickup), ''), 'Offline handover'),
      coalesce(nullif(trim(p_return), ''), 'Offline return'),
      v_days, v_daily_rate, v_subtotal, v_deposit, v_total,
      v_status, v_pay_status, v_source,
      v_cust_name, nullif(trim(p_customer_phone), ''),
      nullif(trim(p_notes), ''), v_actor,
      case when p_mark_active then now() else null end
    ) returning id, booking_reference into v_id, v_ref;
  exception when exclusion_violation then
    raise exception 'Cannot create offline booking: dates overlap with an existing reservation for this motorcycle' using errcode = '23P01';
  end;

  insert into public.booking_status_history (booking_id, old_status, new_status, changed_by, notes)
  values (
    v_id, null, v_status, v_actor,
    case v_source when 'offline_owner' then 'Offline booking recorded by owner' else 'Offline booking recorded by Draiive' end
      || case when p_paid_offline then ' (paid offline via ' || replace(p_payment_method::text, '_', ' ') || ')' else ' (unpaid)' end
  );

  -- For Draiive-recorded offline bookings that are paid offline, log a verified payment in the company ledger
  if p_paid_offline and v_source = 'offline_admin' and v_total > 0 then
    insert into public.payments (
      booking_id, amount, method, status, transaction_reference, provider, notes, recorded_by, paid_at
    ) values (
      v_id, v_total, p_payment_method, 'paid',
      nullif(trim(p_payment_ref), ''), 'offline',
      'Paid offline at booking entry', v_actor, now()
    );
  end if;

  -- Notifications so both sides stay in sync
  if v_source = 'offline_owner' then
    perform public.notify_admins(
      'Offline booking added by owner',
      v_ref || ': ' || v_bike.brand || ' ' || v_bike.model || ' (' || v_bike.plate_number || ') blocked ' || p_start || ' → ' || p_end || '.',
      'offline_booking', '/admin/bookings/' || v_id, v_id
    );
  elsif v_bike.owner_id is not null then
    perform public.notify_user(
      v_bike.owner_id,
      'Offline booking recorded for your motorcycle',
      v_ref || ': ' || v_bike.brand || ' ' || v_bike.model || ' booked ' || p_start || ' → ' || p_end || '.',
      'owner_booking_confirmed', '/owner/fleet/' || v_bike.id, v_id
    );
  end if;

  return v_id;
end $$;

-- 5) Allow an owner to cancel or complete ONLY an offline booking THEY created on their own bike
create or replace function public.owner_update_offline_booking(
  p_booking uuid, p_new public.booking_status, p_notes text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_bike public.motorcycles;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;
  select * into v_bike from public.motorcycles where id = b.motorcycle_id;
  if v_bike.owner_id is distinct from auth.uid() or b.source <> 'offline_owner' then
    raise exception 'Owners can only update their own offline bookings' using errcode = '42501';
  end if;
  if p_new not in ('cancelled', 'active', 'completed') then
    raise exception 'Invalid status change';
  end if;
  perform public._apply_booking_status(p_booking, p_new, auth.uid(), coalesce(nullif(trim(p_notes), ''), 'Updated by owner'));
end $$;

grant execute on function
  public.create_offline_booking(uuid, date, date, text, text, uuid, text, text, numeric, numeric, boolean, public.payment_method, text, boolean, text),
  public.owner_update_offline_booking(uuid, public.booking_status, text)
to authenticated;
