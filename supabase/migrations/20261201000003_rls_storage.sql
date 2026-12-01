-- =====================================================================
-- DRAIIVE.ID  |  Migration 3: Row Level Security, views, grants, storage
-- Principle: deny by default. Writes to bookings/payments/payouts only via
-- SECURITY DEFINER functions. Owners only ever read their own data.
-- =====================================================================

-- ---------- Baseline grants -----------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Re-grant execute on RPCs that clients may call (authorization is inside each function)
grant execute on function
  public.app_role(), public.is_admin(), public.is_staff_or_admin(), public.has_perm(text),
  public.owns_motorcycle(uuid),
  public.mark_notifications_read(uuid[]),
  public.create_booking_request(uuid, date, date, text, text, text),
  public.transition_booking(uuid, public.booking_status, text),
  public.set_booking_admin_notes(uuid, text),
  public.record_manual_payment(uuid, numeric, public.payment_method, text, text),
  public.submit_payment_proof(uuid, numeric, text, text),
  public.review_payment(uuid, boolean, text),
  public.record_refund(uuid, numeric, public.payment_method, text),
  public.set_motorcycle_maintenance(uuid, boolean),
  public.admin_update_user(uuid, public.user_role, text[], boolean),
  public.calc_rental_price(uuid, integer)
to authenticated;

-- Public (anonymous) read-only helpers for the catalogue
grant execute on function
  public.is_admin(), public.is_staff_or_admin(), public.has_perm(text), public.owns_motorcycle(uuid),
  public.is_motorcycle_available(uuid, date, date),
  public.motorcycle_booked_ranges(uuid),
  public.calc_rental_price(uuid, integer)
to anon, authenticated;

-- ---------- Public & owner views (curated columns only) --------------
create or replace view public.public_motorcycles as
select m.id, m.brand, m.model, m.year, m.category, m.engine_capacity, m.transmission, m.color,
       m.description, m.features, m.daily_price, m.weekly_price, m.monthly_price, m.deposit_amount,
       m.status, m.is_demo,
       (select i.storage_path from public.motorcycle_images i
         where i.motorcycle_id = m.id order by i.is_primary desc, i.sort_order, i.created_at limit 1) as primary_image,
       coalesce((select array_agg(i.storage_path order by i.is_primary desc, i.sort_order, i.created_at)
                   from public.motorcycle_images i where i.motorcycle_id = m.id), '{}') as image_paths
  from public.motorcycles m
 where m.is_published and m.is_active;

create or replace view public.public_settings as
select key, value from public.app_settings
 where key in ('booking.min_age_requirements', 'booking.min_upfront_percent', 'booking.payment_window_hours');

-- Owner's view of rentals on THEIR bikes. No customer contact data, deposits, payments or admin notes.
create or replace view public.owner_rentals as
select b.id, b.booking_reference, b.motorcycle_id, m.owner_id,
       split_part(p.full_name, ' ', 1) as customer_first_name,
       b.start_date, b.end_date, b.rental_days, b.status,
       b.subtotal as gross_revenue,
       public.commission_for(m.owner_id, b.subtotal, b.start_date) as est_commission,
       b.subtotal - public.commission_for(m.owner_id, b.subtotal, b.start_date) as est_owner_amount,
       b.created_at
  from public.bookings b
  join public.motorcycles m on m.id = b.motorcycle_id
  join public.profiles p on p.id = b.customer_id
 where m.owner_id = auth.uid()
   and b.status in ('confirmed', 'active', 'completed');

grant select on public.public_motorcycles, public.public_settings to anon, authenticated;
grant select on public.owner_rentals to authenticated;
-- commission_for self-checks the caller, so owners cannot probe other owners' rates.
grant execute on function public.commission_for(uuid, numeric, date) to authenticated;

-- ---------- Enable RLS everywhere -------------------------------------
alter table public.app_settings         enable row level security;
alter table public.profiles             enable row level security;
alter table public.motorcycles          enable row level security;
alter table public.motorcycle_images    enable row level security;
alter table public.motorcycle_documents enable row level security;
alter table public.bookings             enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.rental_agreements    enable row level security;
alter table public.service_records      enable row level security;
alter table public.complaints           enable row level security;
alter table public.inspections          enable row level security;
alter table public.attachments          enable row level security;
alter table public.payments             enable row level security;
alter table public.payment_events       enable row level security;
alter table public.notifications        enable row level security;
alter table public.owner_agreements     enable row level security;
alter table public.owner_payouts        enable row level security;
alter table public.audit_log            enable row level security;

-- ---------- app_settings ---------------------------------------------
grant select, update on public.app_settings to authenticated;
create policy settings_admin_read   on public.app_settings for select to authenticated using (public.is_admin());
create policy settings_admin_update on public.app_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- profiles --------------------------------------------------
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
create policy profiles_self_read on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_staff_read on public.profiles for select to authenticated using (public.is_staff_or_admin());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- motorcycles -----------------------------------------------
grant select, insert, update on public.motorcycles to authenticated;
create policy moto_owner_read on public.motorcycles for select to authenticated using (owner_id = auth.uid());
create policy moto_staff_read on public.motorcycles for select to authenticated using (public.is_staff_or_admin());
create policy moto_insert on public.motorcycles for insert to authenticated with check (public.has_perm('fleet_register'));
create policy moto_update on public.motorcycles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Public images only for published bikes (function bypasses RLS on motorcycles)
create or replace function public.is_bike_public(p_moto uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.motorcycles where id = p_moto and is_published and is_active)
$$;
grant execute on function public.is_bike_public(uuid) to anon, authenticated;

grant select on public.motorcycle_images to anon, authenticated;
grant insert, update, delete on public.motorcycle_images to authenticated;
create policy moto_images_public_read on public.motorcycle_images for select to anon, authenticated
  using (public.is_bike_public(motorcycle_id) or public.is_staff_or_admin() or public.owns_motorcycle(motorcycle_id));
create policy moto_images_write on public.motorcycle_images for all to authenticated
  using (public.has_perm('fleet_register')) with check (public.has_perm('fleet_register'));

grant select, insert, update on public.motorcycle_documents to authenticated;
create policy moto_docs_read on public.motorcycle_documents for select to authenticated using (public.has_perm('fleet_register'));
create policy moto_docs_insert on public.motorcycle_documents for insert to authenticated with check (public.has_perm('fleet_register'));
create policy moto_docs_update on public.motorcycle_documents for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- bookings (read-only for clients; mutations via RPC) --------
grant select on public.bookings, public.booking_status_history, public.rental_agreements to authenticated;
create policy bookings_customer_read on public.bookings for select to authenticated using (customer_id = auth.uid());
create policy bookings_staff_read on public.bookings for select to authenticated using (public.has_perm('bookings'));
create policy bookings_payments_staff_read on public.bookings for select to authenticated using (public.has_perm('payments'));

create policy history_customer_read on public.booking_status_history for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy history_staff_read on public.booking_status_history for select to authenticated using (public.has_perm('bookings'));

create policy agreements_customer_read on public.rental_agreements for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy agreements_staff_read on public.rental_agreements for select to authenticated using (public.has_perm('bookings'));

-- ---------- service records -------------------------------------------
grant select, insert, update on public.service_records to authenticated;
create policy service_owner_read on public.service_records for select to authenticated using (public.owns_motorcycle(motorcycle_id));
create policy service_staff_read on public.service_records for select to authenticated using (public.has_perm('maintenance'));
create policy service_insert on public.service_records for insert to authenticated with check (public.has_perm('maintenance'));
create policy service_update on public.service_records for update to authenticated
  using (public.has_perm('maintenance')) with check (public.has_perm('maintenance'));

-- ---------- complaints --------------------------------------------------
grant select, insert, update on public.complaints to authenticated;
create policy complaints_customer_read on public.complaints for select to authenticated using (customer_id = auth.uid());
create policy complaints_owner_read on public.complaints for select to authenticated using (public.owns_motorcycle(motorcycle_id));
create policy complaints_staff_read on public.complaints for select to authenticated using (public.has_perm('complaints'));
create policy complaints_customer_insert on public.complaints for insert to authenticated
  with check (
    customer_id = auth.uid()
    and exists (select 1 from public.bookings b
                 where b.customer_id = auth.uid() and b.motorcycle_id = complaints.motorcycle_id
                   and (complaints.booking_id is null or b.id = complaints.booking_id)
                   and b.status in ('confirmed', 'active', 'completed'))
  );
create policy complaints_staff_insert on public.complaints for insert to authenticated with check (public.has_perm('complaints'));
create policy complaints_staff_update on public.complaints for update to authenticated
  using (public.has_perm('complaints')) with check (public.has_perm('complaints'));

-- ---------- inspections -------------------------------------------------
grant select, insert on public.inspections to authenticated;
create policy inspections_owner_read on public.inspections for select to authenticated using (public.owns_motorcycle(motorcycle_id));
create policy inspections_staff_read on public.inspections for select to authenticated using (public.has_perm('inspections'));
create policy inspections_insert on public.inspections for insert to authenticated
  with check (public.has_perm('inspections') and performed_by = auth.uid());

-- ---------- attachments ---------------------------------------------------
create or replace function public.attachment_bike(p_type public.attachment_related, p_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select case p_type
    when 'complaint'      then (select motorcycle_id from public.complaints where id = p_id)
    when 'inspection'     then (select motorcycle_id from public.inspections where id = p_id)
    when 'service_record' then (select motorcycle_id from public.service_records where id = p_id)
    when 'motorcycle'     then p_id
    else null end
$$;

create or replace function public.attachment_is_mine(p_type public.attachment_related, p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_type
    when 'booking'   then exists (select 1 from public.bookings where id = p_id and customer_id = auth.uid())
    when 'payment'   then exists (select 1 from public.payments p join public.bookings b on b.id = p.booking_id
                                   where p.id = p_id and b.customer_id = auth.uid())
    when 'complaint' then exists (select 1 from public.complaints where id = p_id and customer_id = auth.uid())
    else false end
$$;

create or replace function public.attachment_staff_ok(p_type public.attachment_related)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_type
    when 'booking'        then public.has_perm('bookings') or public.has_perm('payments')
    when 'payment'        then public.has_perm('payments')
    when 'complaint'      then public.has_perm('complaints')
    when 'inspection'     then public.has_perm('inspections')
    when 'service_record' then public.has_perm('maintenance')
    when 'motorcycle'     then public.has_perm('fleet_register')
    end
$$;
grant execute on function public.attachment_bike(public.attachment_related, uuid),
  public.attachment_is_mine(public.attachment_related, uuid),
  public.attachment_staff_ok(public.attachment_related) to authenticated;

grant select, insert on public.attachments to authenticated;
create policy attachments_read on public.attachments for select to authenticated
  using (
    uploaded_by = auth.uid()
    or public.attachment_is_mine(related_type, related_id)
    or public.attachment_staff_ok(related_type)
    or (owner_visible and public.owns_motorcycle(public.attachment_bike(related_type, related_id)))
  );
create policy attachments_insert on public.attachments for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and (public.attachment_is_mine(related_type, related_id) or public.attachment_staff_ok(related_type))
    -- customers may only place files under their own storage folder
    and (public.is_staff_or_admin() or split_part(file_url, '/', 1) = auth.uid()::text)
    -- only staff may expose a file to an owner
    and (not owner_visible or public.is_staff_or_admin())
  );

-- ---------- payments (read-only; mutations via RPC) -----------------------
grant select on public.payments to authenticated;
create policy payments_customer_read on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy payments_staff_read on public.payments for select to authenticated using (public.has_perm('payments'));
-- payment_events: no policies => service role only

-- ---------- notifications ---------------------------------------------------
grant select on public.notifications to authenticated;
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());

-- ---------- owner finance: owners see only their own; admin manages -------
grant select, insert, update on public.owner_agreements, public.owner_payouts to authenticated;
create policy agreements_owner_read on public.owner_agreements for select to authenticated using (owner_id = auth.uid());
create policy agreements_admin_all on public.owner_agreements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy payouts_owner_read on public.owner_payouts for select to authenticated using (owner_id = auth.uid());
create policy payouts_admin_all on public.owner_payouts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- audit log -------------------------------------------------------
grant select on public.audit_log to authenticated;
create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_admin());

-- ---------- Realtime for the notification bell ------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- =====================================================================
-- Storage buckets & policies
-- Private bucket paths: <customer_uid>/... (customer files) or <entity_uid>/... (staff files)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('motorcycle-images',     'motorcycle-images',     true,  5242880,  array['image/jpeg','image/png','image/webp']),
  ('motorcycle-documents',  'motorcycle-documents',  false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('booking-documents',     'booking-documents',     false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('inspection-photos',     'inspection-photos',     false, 8388608,  array['image/jpeg','image/png','image/webp']),
  ('complaint-attachments', 'complaint-attachments', false, 8388608,  array['image/jpeg','image/png','image/webp','application/pdf']),
  ('service-records',       'service-records',       false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- motorcycle-images: world-readable, staff/admin with fleet permission write
create policy "moto images public read" on storage.objects for select
  using (bucket_id = 'motorcycle-images');
create policy "moto images staff write" on storage.objects for insert to authenticated
  with check (bucket_id = 'motorcycle-images' and public.has_perm('fleet_register'));
create policy "moto images staff update" on storage.objects for update to authenticated
  using (bucket_id = 'motorcycle-images' and public.has_perm('fleet_register'));
create policy "moto images staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'motorcycle-images' and public.has_perm('fleet_register'));

-- motorcycle-documents: staff with fleet permission only
create policy "moto docs staff read" on storage.objects for select to authenticated
  using (bucket_id = 'motorcycle-documents' and public.has_perm('fleet_register'));
create policy "moto docs staff write" on storage.objects for insert to authenticated
  with check (bucket_id = 'motorcycle-documents' and public.has_perm('fleet_register'));

-- booking-documents: customer own folder; staff with booking/payment permission can read
create policy "booking docs customer insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'booking-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "booking docs customer read" on storage.objects for select to authenticated
  using (bucket_id = 'booking-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "booking docs staff read" on storage.objects for select to authenticated
  using (bucket_id = 'booking-documents' and (public.has_perm('bookings') or public.has_perm('payments')));

-- complaint-attachments
create policy "complaint files customer insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "complaint files customer read" on storage.objects for select to authenticated
  using (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "complaint files staff read" on storage.objects for select to authenticated
  using (bucket_id = 'complaint-attachments' and public.has_perm('complaints'));

-- inspection-photos
create policy "inspection photos staff read" on storage.objects for select to authenticated
  using (bucket_id = 'inspection-photos' and public.has_perm('inspections'));
create policy "inspection photos staff write" on storage.objects for insert to authenticated
  with check (bucket_id = 'inspection-photos' and public.has_perm('inspections'));

-- service-records
create policy "service files staff read" on storage.objects for select to authenticated
  using (bucket_id = 'service-records' and public.has_perm('maintenance'));
create policy "service files staff write" on storage.objects for insert to authenticated
  with check (bucket_id = 'service-records' and public.has_perm('maintenance'));

-- NOTE: owners never get direct storage access. The app verifies an attachment row is
-- visible to them through RLS (owner_visible = true on their own bike) and then returns
-- a short-lived signed URL generated server-side.
