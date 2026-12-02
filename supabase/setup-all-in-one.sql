-- =====================================================================
-- DRAIIVE.ID — ALL-IN-ONE SUPABASE SETUP SQL
-- Copy & paste this ENTIRE file into Supabase Dashboard -> SQL Editor -> Run.
-- =====================================================================

-- >>> 20261201000001_schema.sql
-- =====================================================================
-- DRAIIVE.ID  |  Migration 1: core schema
-- All timestamps are timestamptz (stored as UTC). Display in Asia/Makassar.
-- Money is numeric(14,2) in IDR. Nothing important is ever hard-deleted.
-- =====================================================================

create extension if not exists btree_gist;

-- ---------- Enums ----------------------------------------------------
create type public.user_role as enum ('customer', 'owner', 'staff', 'admin');
create type public.ownership_type as enum ('company', 'external');
create type public.motorcycle_status as enum ('available', 'reserved', 'rented', 'maintenance', 'inactive');
create type public.transmission_type as enum ('automatic', 'manual', 'semi_automatic');
create type public.motorcycle_category as enum ('scooter', 'sport', 'adventure', 'touring', 'naked', 'cruiser', 'trail', 'electric');
create type public.booking_status as enum ('pending', 'approved', 'rejected', 'confirmed', 'active', 'completed', 'cancelled', 'expired');
create type public.booking_payment_status as enum ('unpaid', 'partial', 'paid', 'refunded');
create type public.payment_method as enum ('cash', 'bank_transfer', 'online');
create type public.payment_status as enum ('pending', 'awaiting_review', 'paid', 'failed', 'rejected', 'cancelled');
create type public.payment_kind as enum ('payment', 'refund');
create type public.service_type as enum ('oil_change', 'tire_change', 'brake_service', 'battery_replacement', 'engine_service', 'full_service', 'general_repair', 'other');
create type public.complaint_category as enum ('mechanical', 'safety', 'cleanliness', 'damage', 'billing', 'service', 'other');
create type public.complaint_severity as enum ('low', 'medium', 'high', 'critical');
create type public.complaint_status as enum ('open', 'in_progress', 'resolved', 'closed');
create type public.inspection_type as enum ('before_rental', 'after_rental', 'routine');
create type public.commission_type as enum ('percentage', 'fixed_per_booking');
create type public.agreement_status as enum ('draft', 'active', 'ended');
create type public.payout_status as enum ('pending', 'paid', 'cancelled');
create type public.attachment_related as enum ('booking', 'payment', 'complaint', 'inspection', 'service_record', 'motorcycle');

-- ---------- Generic helpers -----------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- App settings --------------------------------------------
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (key, value, description) values
  ('booking.pending_expiry_hours',  '24'::jsonb, 'Hours a PENDING booking can wait for admin review before it expires.'),
  ('booking.payment_window_hours',  '24'::jsonb, 'Hours a customer has to pay after approval before the reservation is released.'),
  ('booking.min_upfront_percent',   '50'::jsonb, 'Percent of total price that must be paid before a booking becomes CONFIRMED.'),
  ('owner.default_commission_percent', '30'::jsonb, 'Draiive commission when an owner has no active agreement.'),
  ('booking.min_age_requirements',  '"Valid passport/ID and a motorcycle driving licence (international permit with A class)."'::jsonb, 'Rental requirement text shown to customers.');

-- ---------- Profiles -------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  full_name         text not null default '',
  email             text not null,
  phone             text,
  role              public.user_role not null default 'customer',
  staff_permissions text[] not null default '{}',
  avatar_url        text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint staff_permissions_valid check (
    staff_permissions <@ array['bookings','fleet_register','maintenance','complaints','inspections','payments']::text[]
  )
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- Motorcycles ---------------------------------------------
create table public.motorcycles (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid references public.profiles (id) on delete restrict,
  ownership_type   public.ownership_type not null default 'company',
  brand            text not null,
  model            text not null,
  year             smallint not null,
  plate_number     text not null,
  category         public.motorcycle_category not null default 'scooter',
  engine_capacity  integer not null,                       -- cc
  transmission     public.transmission_type not null default 'automatic',
  color            text,
  mileage          integer not null default 0,             -- km
  description      text,
  features         text[] not null default '{}',
  daily_price      numeric(14,2) not null,
  weekly_price     numeric(14,2),
  monthly_price    numeric(14,2),
  deposit_amount   numeric(14,2) not null default 0,
  -- Operational intent flags. `status` below is DERIVED by trigger only.
  is_active        boolean not null default true,          -- false => INACTIVE
  maintenance_mode boolean not null default false,         -- true  => MAINTENANCE
  status           public.motorcycle_status not null default 'available',
  is_published     boolean not null default false,
  is_demo          boolean not null default false,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint moto_owner_consistency check (
    (ownership_type = 'company'  and owner_id is null) or
    (ownership_type = 'external' and owner_id is not null)
  ),
  constraint moto_year_range check (year between 1990 and 2100),
  constraint moto_engine_positive check (engine_capacity > 0),
  constraint moto_mileage_nonneg check (mileage >= 0),
  constraint moto_prices_valid check (
    daily_price > 0
    and (weekly_price  is null or weekly_price  > 0)
    and (monthly_price is null or monthly_price > 0)
    and deposit_amount >= 0
  )
);
create unique index motorcycles_plate_key on public.motorcycles (upper(regexp_replace(plate_number, '\s+', '', 'g')));
create index motorcycles_owner_idx on public.motorcycles (owner_id);
create index motorcycles_status_idx on public.motorcycles (status);
create index motorcycles_published_idx on public.motorcycles (is_published) where is_published;
create trigger motorcycles_updated_at before update on public.motorcycles
  for each row execute function public.set_updated_at();

create table public.motorcycle_images (
  id            uuid primary key default gen_random_uuid(),
  motorcycle_id uuid not null references public.motorcycles (id) on delete cascade,
  storage_path  text not null,
  is_primary    boolean not null default false,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);
create index motorcycle_images_moto_idx on public.motorcycle_images (motorcycle_id, sort_order);
create unique index motorcycle_images_primary_key on public.motorcycle_images (motorcycle_id) where is_primary;

create table public.motorcycle_documents (
  id            uuid primary key default gen_random_uuid(),
  motorcycle_id uuid not null references public.motorcycles (id) on delete cascade,
  document_type text not null,                              -- registration (STNK), insurance, tax, ...
  file_url      text not null,                              -- storage path in private bucket
  expiry_date   date,
  created_at    timestamptz not null default now()
);
create index motorcycle_documents_moto_idx on public.motorcycle_documents (motorcycle_id);
create index motorcycle_documents_expiry_idx on public.motorcycle_documents (expiry_date) where expiry_date is not null;

-- ---------- Bookings -------------------------------------------------
create sequence public.booking_reference_seq start 1001;

create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  booking_reference text not null unique
                    default ('DRV-' || to_char(now() at time zone 'Asia/Makassar', 'YYMM') || '-' || lpad(nextval('public.booking_reference_seq')::text, 5, '0')),
  customer_id       uuid not null references public.profiles (id) on delete restrict,
  motorcycle_id     uuid not null references public.motorcycles (id) on delete restrict,
  start_date        date not null,                         -- pickup day (Bali local)
  end_date          date not null,                         -- return day (exclusive for availability)
  pickup_location   text not null,
  return_location   text not null,
  rental_days       integer not null,
  daily_rate        numeric(14,2) not null,                -- effective average daily rate
  subtotal          numeric(14,2) not null,                -- rental revenue (excl. deposit)
  deposit_amount    numeric(14,2) not null default 0,
  total_price       numeric(14,2) not null,
  status            public.booking_status not null default 'pending',
  payment_status    public.booking_payment_status not null default 'unpaid',
  customer_notes    text,
  admin_notes       text,
  cancellation_reason text,
  assigned_staff_id uuid references public.profiles (id) on delete set null,
  expires_at        timestamptz,                           -- review / payment deadline
  picked_up_at      timestamptz,
  returned_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint booking_dates_valid check (end_date > start_date),
  constraint booking_days_valid check (rental_days = end_date - start_date and rental_days > 0),
  constraint booking_money_valid check (subtotal >= 0 and deposit_amount >= 0 and total_price = subtotal + deposit_amount),
  -- HARD GUARANTEE: no two blocking reservations overlap for one motorcycle.
  -- Blocking = approved (awaiting payment, time-limited), confirmed, active.
  constraint bookings_no_overlap exclude using gist (
    motorcycle_id with =,
    daterange(start_date, end_date, '[)') with &&
  ) where (status in ('approved', 'confirmed', 'active'))
);
create index bookings_customer_idx on public.bookings (customer_id, created_at desc);
create index bookings_moto_idx on public.bookings (motorcycle_id, start_date);
create index bookings_status_idx on public.bookings (status);
create index bookings_expires_idx on public.bookings (expires_at) where status in ('pending', 'approved');
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.booking_status_history (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  old_status public.booking_status,
  new_status public.booking_status not null,
  changed_by uuid references public.profiles (id) on delete set null,   -- null = system
  notes      text,
  created_at timestamptz not null default now()
);
create index booking_history_booking_idx on public.booking_status_history (booking_id, created_at);

create table public.rental_agreements (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references public.bookings (id) on delete restrict,
  agreement_url text,
  signed_at     timestamptz,
  created_at    timestamptz not null default now()
);

-- ---------- Maintenance / complaints / inspections -------------------
create table public.service_records (
  id                   uuid primary key default gen_random_uuid(),
  motorcycle_id        uuid not null references public.motorcycles (id) on delete restrict,
  service_type         public.service_type not null,
  description          text,
  service_date         date not null,
  mileage              integer,
  cost                 numeric(14,2) not null default 0,
  service_provider     text,
  next_service_date    date,
  next_service_mileage integer,
  complaint_id         uuid,                               -- optional link, FK added below
  created_by           uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint service_cost_nonneg check (cost >= 0),
  constraint service_mileage_nonneg check (mileage is null or mileage >= 0)
);
create index service_records_moto_idx on public.service_records (motorcycle_id, service_date desc);
create index service_records_next_idx on public.service_records (next_service_date) where next_service_date is not null;
create trigger service_records_updated_at before update on public.service_records
  for each row execute function public.set_updated_at();

create table public.complaints (
  id               uuid primary key default gen_random_uuid(),
  motorcycle_id    uuid not null references public.motorcycles (id) on delete restrict,
  booking_id       uuid references public.bookings (id) on delete restrict,
  customer_id      uuid not null references public.profiles (id) on delete restrict,
  category         public.complaint_category not null default 'other',
  severity         public.complaint_severity not null default 'medium',
  description      text not null,
  status           public.complaint_status not null default 'open',
  resolution_notes text,
  assigned_to      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint complaint_description_len check (char_length(description) between 5 and 4000)
);
create index complaints_moto_idx on public.complaints (motorcycle_id);
create index complaints_customer_idx on public.complaints (customer_id);
create index complaints_status_idx on public.complaints (status, severity);
create trigger complaints_updated_at before update on public.complaints
  for each row execute function public.set_updated_at();
alter table public.service_records
  add constraint service_records_complaint_fk foreign key (complaint_id) references public.complaints (id) on delete set null;

create table public.inspections (
  id              uuid primary key default gen_random_uuid(),
  motorcycle_id   uuid not null references public.motorcycles (id) on delete restrict,
  booking_id      uuid references public.bookings (id) on delete restrict,
  inspection_type public.inspection_type not null,
  mileage         integer,
  fuel_level      smallint,                                -- percent 0-100
  condition_notes text,
  existing_damage text,
  performed_by    uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint inspection_fuel_range check (fuel_level is null or fuel_level between 0 and 100)
);
create index inspections_moto_idx on public.inspections (motorcycle_id, created_at desc);
create index inspections_booking_idx on public.inspections (booking_id);

create table public.attachments (
  id            uuid primary key default gen_random_uuid(),
  related_type  public.attachment_related not null,
  related_id    uuid not null,
  bucket        text not null,
  file_url      text not null,                             -- storage path (never a public URL for private buckets)
  file_type     text not null,                             -- MIME type
  label         text,                                      -- e.g. id_document, drivers_license, payment_proof
  owner_visible boolean not null default false,            -- may the motorcycle's owner see it?
  uploaded_by   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index attachments_related_idx on public.attachments (related_type, related_id);

-- ---------- Payments -------------------------------------------------
create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  booking_id            uuid not null references public.bookings (id) on delete restrict,
  kind                  public.payment_kind not null default 'payment',
  amount                numeric(14,2) not null,
  currency              char(3) not null default 'IDR',
  method                public.payment_method not null,
  status                public.payment_status not null default 'pending',
  transaction_reference text,
  provider              text,                              -- 'manual' | 'midtrans'
  notes                 text,
  recorded_by           uuid references public.profiles (id) on delete set null,
  paid_at               timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint payment_amount_positive check (amount > 0)
);
create index payments_booking_idx on public.payments (booking_id);
create index payments_status_idx on public.payments (status);
-- Idempotency: a provider transaction reference can only ever be stored once.
create unique index payments_provider_ref_key on public.payments (provider, transaction_reference)
  where transaction_reference is not null and provider is not null;
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- Raw, signature-verified gateway notifications (Midtrans). Unique event id => no double processing.
create table public.payment_events (
  id          uuid primary key default gen_random_uuid(),
  provider    text not null,
  event_id    text not null,
  payment_id  uuid references public.payments (id) on delete set null,
  payload     jsonb not null,
  processed_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (provider, event_id)
);

-- ---------- Notifications -------------------------------------------
create table public.notifications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  title             text not null,
  message           text not null,
  notification_type text not null,
  link              text,
  related_id        uuid,
  read_at           timestamptz,
  created_at        timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_dedupe_idx on public.notifications (user_id, notification_type, related_id);

-- ---------- Owners: agreements & payouts -----------------------------
create table public.owner_agreements (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete restrict,
  commission_type  public.commission_type not null default 'percentage',
  commission_value numeric(14,2) not null,
  agreement_start  date not null,
  agreement_end    date,
  status           public.agreement_status not null default 'active',
  notes            text,
  created_at       timestamptz not null default now(),
  constraint agreement_dates_valid check (agreement_end is null or agreement_end >= agreement_start),
  constraint agreement_value_valid check (
    commission_value >= 0 and (commission_type <> 'percentage' or commission_value <= 100)
  )
);
create index owner_agreements_owner_idx on public.owner_agreements (owner_id, agreement_start desc);
-- One active agreement at a time per owner for any date.
alter table public.owner_agreements
  add constraint owner_agreements_no_overlap exclude using gist (
    owner_id with =,
    daterange(agreement_start, coalesce(agreement_end, 'infinity'::date), '[]') with &&
  ) where (status = 'active');

create table public.owner_payouts (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references public.profiles (id) on delete restrict,
  booking_id        uuid not null unique references public.bookings (id) on delete restrict,
  gross_revenue     numeric(14,2) not null,
  commission_amount numeric(14,2) not null,
  owner_amount      numeric(14,2) not null,
  payout_status     public.payout_status not null default 'pending',
  paid_at           timestamptz,
  notes             text,
  created_at        timestamptz not null default now(),
  constraint payout_math check (owner_amount = gross_revenue - commission_amount and commission_amount >= 0 and owner_amount >= 0)
);
create index owner_payouts_owner_idx on public.owner_payouts (owner_id, created_at desc);

-- ---------- Audit log ------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,                               -- INSERT / UPDATE / DELETE-ATTEMPT / custom
  entity_type text not null,
  entity_id   text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);
create index audit_actor_idx on public.audit_log (actor_id, created_at desc);

-- >>> 20261201000002_logic.sql
-- =====================================================================
-- DRAIIVE.ID  |  Migration 2: business logic (functions & triggers)
-- All privileged mutations run as SECURITY DEFINER with explicit
-- authorization checks, a pinned search_path, and audit trail.
-- =====================================================================

-- ---------- Authorization helpers -----------------------------------
create or replace function public.app_role()
returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'admin', false)
$$;

create or replace function public.is_staff_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() in ('staff', 'admin'), false)
$$;

-- Admin => always true. Staff => only for permissions explicitly granted.
create or replace function public.has_perm(p_perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when role = 'admin' then true
      when role = 'staff' then p_perm = any (staff_permissions)
      else false
    end
    from public.profiles where id = auth.uid() and is_active
  ), false)
$$;

create or replace function public.owns_motorcycle(p_moto uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.motorcycles where id = p_moto and owner_id = auth.uid())
$$;

create or replace function public.require_perm(p_perm text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not public.has_perm(p_perm) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
end $$;

create or replace function public.setting_numeric(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.app_settings where key = p_key), p_default)
$$;

-- ---------- Profile bootstrap & role protection ----------------------
-- Roles are NEVER taken from client-controlled signup metadata.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_profile_privileged_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role
      or new.staff_permissions is distinct from old.staff_permissions
      or new.is_active is distinct from old.is_active
      or new.email is distinct from old.email)
     and auth.uid() is not null           -- direct SQL / service role are trusted
     and not public.is_admin() then
    raise exception 'Only an administrator can change role, permissions, status or email' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- Admin-only: change a user's role / permissions / active flag.
create or replace function public.admin_update_user(
  p_user uuid, p_role public.user_role, p_permissions text[] default '{}', p_is_active boolean default true
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_user = auth.uid() and (p_role <> 'admin' or not p_is_active) then
    raise exception 'You cannot demote or deactivate your own admin account';
  end if;
  update public.profiles
     set role = p_role,
         staff_permissions = case when p_role = 'staff' then coalesce(p_permissions, '{}') else '{}' end,
         is_active = p_is_active
   where id = p_user;
  if not found then raise exception 'User not found'; end if;
end $$;

-- ---------- Audit ----------------------------------------------------
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  if tg_op = 'DELETE' then
    v_id := (to_jsonb(old) ->> 'id');
    insert into public.audit_log (actor_id, action, entity_type, entity_id, old_data)
    values (auth.uid(), 'DELETE', tg_table_name, v_id, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then return new; end if;
    v_id := (to_jsonb(new) ->> 'id');
    insert into public.audit_log (actor_id, action, entity_type, entity_id, old_data, new_data)
    values (auth.uid(), 'UPDATE', tg_table_name, v_id, to_jsonb(old), to_jsonb(new));
    return new;
  else
    v_id := (to_jsonb(new) ->> 'id');
    insert into public.audit_log (actor_id, action, entity_type, entity_id, new_data)
    values (auth.uid(), 'INSERT', tg_table_name, v_id, to_jsonb(new));
    return new;
  end if;
end $$;

create or replace function public.audit_custom(p_action text, p_entity text, p_id text, p_data jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, entity_type, entity_id, new_data)
  values (auth.uid(), p_action, p_entity, p_id, p_data)
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','motorcycles','bookings','payments','service_records',
                           'complaints','inspections','owner_agreements','owner_payouts',
                           'motorcycle_documents','app_settings']
  loop
    execute format('create trigger %I after insert or update on public.%I for each row execute function public.audit_row_change()', t || '_audit', t);
  end loop;
end $$;

-- Append-only / no hard delete on history that matters.
create or replace function public.block_destructive_change()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception '% on % is not allowed: records are retained for audit purposes', tg_op, tg_table_name
    using errcode = '42501';
end $$;

do $$
declare t text;
begin
  foreach t in array array['motorcycles','bookings','booking_status_history','payments','payment_events',
                           'service_records','complaints','inspections','owner_agreements','owner_payouts','rental_agreements']
  loop
    execute format('create trigger %I before delete on public.%I for each row execute function public.block_destructive_change()', t || '_no_delete', t);
  end loop;
end $$;

create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function public.block_destructive_change();
create trigger booking_history_immutable before update on public.booking_status_history
  for each row execute function public.block_destructive_change();

-- ---------- Notifications -------------------------------------------
create or replace function public.notify_user(
  p_user uuid, p_title text, p_message text, p_type text, p_link text default null, p_related uuid default null
) returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, message, notification_type, link, related_id)
  select p_user, p_title, p_message, p_type, p_link, p_related
  where p_user is not null
$$;

create or replace function public.notify_admins(
  p_title text, p_message text, p_type text, p_link text default null, p_related uuid default null
) returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, message, notification_type, link, related_id)
  select id, p_title, p_message, p_type, p_link, p_related
  from public.profiles where role = 'admin' and is_active
$$;

-- Users may only mark their own notifications as read (column grant + RLS handle the rest).
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language sql security definer set search_path = public as $$
  update public.notifications
     set read_at = now()
   where user_id = auth.uid() and read_at is null
     and (p_ids is null or id = any (p_ids))
$$;

-- ---------- Commission -----------------------------------------------
create or replace function public._commission_for(p_owner uuid, p_gross numeric, p_on date)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare
  a public.owner_agreements;
  v numeric;
begin
  select * into a from public.owner_agreements
   where owner_id = p_owner and status = 'active'
     and agreement_start <= p_on and (agreement_end is null or agreement_end >= p_on)
   order by agreement_start desc limit 1;
  if found then
    if a.commission_type = 'percentage' then
      v := round(p_gross * a.commission_value / 100, 2);
    else
      v := least(a.commission_value, p_gross);
    end if;
  else
    v := round(p_gross * public.setting_numeric('owner.default_commission_percent', 30) / 100, 2);
  end if;
  return least(greatest(v, 0), p_gross);
end $$;

-- Client-facing wrapper: owners may only compute their own commission (never probe another owner's rate).
create or replace function public.commission_for(p_owner uuid, p_gross numeric, p_on date)
returns numeric language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and p_owner <> auth.uid() and not public.is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return public._commission_for(p_owner, p_gross, p_on);
end $$;

-- ---------- Centralized motorcycle status ----------------------------
-- The ONLY place `status` is computed. A BEFORE trigger overwrites whatever
-- a caller tries to put in the column, so no code path can set it directly.
create or replace function public.derive_motorcycle_status(p_moto public.motorcycles)
returns public.motorcycle_status language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not p_moto.is_active then return 'inactive'; end if;
  if p_moto.maintenance_mode then return 'maintenance'; end if;
  -- A critical, unresolved complaint keeps the bike out of service.
  if p_moto.id is not null and exists (
       select 1 from public.complaints c
        where c.motorcycle_id = p_moto.id and c.severity = 'critical'
          and c.status in ('open', 'in_progress')) then
    return 'maintenance';
  end if;
  if p_moto.id is not null then
    if exists (select 1 from public.bookings b
                where b.motorcycle_id = p_moto.id and b.status = 'active') then
      return 'rented';
    end if;
    if exists (select 1 from public.bookings b
                where b.motorcycle_id = p_moto.id and b.status in ('approved', 'confirmed')
                  and daterange(b.start_date, b.end_date, '[)') @> v_today) then
      return 'reserved';
    end if;
  end if;
  return 'available';
end $$;

create or replace function public.motorcycles_set_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_new public.motorcycle_status;
begin
  v_new := public.derive_motorcycle_status(new);
  if tg_op = 'UPDATE' and v_new is distinct from old.status then
    if new.owner_id is not null then
      perform public.notify_user(new.owner_id, 'Motorcycle status changed',
        new.brand || ' ' || new.model || ' (' || new.plate_number || ') is now ' || upper(v_new::text) || '.',
        'motorcycle_status', '/owner/fleet/' || new.id, new.id);
    end if;
    if v_new = 'maintenance' then
      perform public.notify_admins('Motorcycle requires attention',
        new.brand || ' ' || new.model || ' (' || new.plate_number || ') is in maintenance.',
        'motorcycle_attention', '/admin/fleet/' || new.id, new.id);
    end if;
  end if;
  new.status := v_new;
  return new;
end $$;
create trigger motorcycles_derive_status before insert or update on public.motorcycles
  for each row execute function public.motorcycles_set_status();

-- Re-derive status after related data changes (touch => trigger recomputes).
create or replace function public.refresh_motorcycle_status(p_moto uuid)
returns void language sql security definer set search_path = public as $$
  update public.motorcycles set updated_at = now() where id = p_moto
$$;

create or replace function public.trg_refresh_status_from_booking()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_motorcycle_status(new.motorcycle_id);
  return new;
end $$;
create trigger bookings_refresh_status after insert or update of status on public.bookings
  for each row execute function public.trg_refresh_status_from_booking();

create or replace function public.trg_complaint_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_bike public.motorcycles;
begin
  select * into v_bike from public.motorcycles where id = new.motorcycle_id;
  if tg_op = 'INSERT' then
    perform public.notify_admins('New complaint submitted',
      initcap(new.category::text) || ' complaint for ' || v_bike.brand || ' ' || v_bike.model || '.',
      'complaint_submitted', '/admin/complaints', new.id);
    perform public.notify_user(v_bike.owner_id, 'Complaint submitted',
      'A complaint was submitted regarding ' || v_bike.brand || ' ' || v_bike.model || '.',
      'complaint_submitted', '/owner/complaints', new.id);
  elsif new.status is distinct from old.status or new.severity is distinct from old.severity then
    perform public.notify_user(new.customer_id, 'Complaint updated',
      'Your complaint is now ' || replace(new.status::text, '_', ' ') || '.',
      'complaint_updated', '/my-reports', new.id);
  end if;
  perform public.refresh_motorcycle_status(new.motorcycle_id);
  return new;
end $$;
create trigger complaints_after_change after insert or update on public.complaints
  for each row execute function public.trg_complaint_changed();

-- Customers can't set triage fields on their own complaint.
create or replace function public.trg_complaint_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_staff_or_admin() then
    new.status := 'open';
    new.severity := 'medium';
    new.resolution_notes := null;
    new.assigned_to := null;
    new.customer_id := auth.uid();
  end if;
  return new;
end $$;
create trigger complaints_before_insert before insert on public.complaints
  for each row execute function public.trg_complaint_before_insert();

-- ---------- Booking pricing -----------------------------------------
create or replace function public.calc_rental_price(p_moto uuid, p_days integer)
returns table (subtotal numeric, daily_rate numeric, deposit numeric)
language plpgsql stable security definer set search_path = public as $$
declare
  m public.motorcycles;
  months integer; weeks integer; rest integer; total numeric;
begin
  select * into m from public.motorcycles where id = p_moto;
  if not found then raise exception 'Motorcycle not found'; end if;
  if p_days <= 0 then raise exception 'Invalid rental length'; end if;
  months := 0; weeks := 0; rest := p_days; total := 0;
  if m.monthly_price is not null and rest >= 30 then
    months := rest / 30; rest := rest % 30;
  end if;
  if m.weekly_price is not null and rest >= 7 then
    weeks := rest / 7; rest := rest % 7;
  end if;
  total := coalesce(months, 0) * coalesce(m.monthly_price, 0)
         + weeks * coalesce(m.weekly_price, 0)
         + rest * m.daily_price;
  -- Never charge more than the plain daily rate would have cost.
  total := least(total, p_days * m.daily_price);
  return query select round(total, 2), round(total / p_days, 2), m.deposit_amount;
end $$;

-- ---------- Availability --------------------------------------------
create or replace function public.is_motorcycle_available(p_moto uuid, p_start date, p_end date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
      select 1 from public.motorcycles m
       where m.id = p_moto and m.is_active and m.is_published
  ) and not exists (
      select 1 from public.bookings b
       where b.motorcycle_id = p_moto
         and b.status in ('approved', 'confirmed', 'active')
         and daterange(b.start_date, b.end_date, '[)') && daterange(p_start, p_end, '[)')
  )
$$;

-- Date ranges that are taken (no personal data) for the public calendar.
create or replace function public.motorcycle_booked_ranges(p_moto uuid)
returns table (start_date date, end_date date)
language sql stable security definer set search_path = public as $$
  select b.start_date, b.end_date from public.bookings b
   where b.motorcycle_id = p_moto
     and b.status in ('approved', 'confirmed', 'active')
     and b.end_date >= (now() at time zone 'Asia/Makassar')::date
   order by b.start_date
$$;

-- ---------- Create booking request ----------------------------------
create or replace function public.create_booking_request(
  p_motorcycle_id uuid, p_start date, p_end date,
  p_pickup text, p_return text, p_notes text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_days integer;
  v_price record;
  v_id uuid;
  v_bike public.motorcycles;
  v_ref text;
begin
  if v_user is null then raise exception 'Please sign in to book' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = v_user and is_active) then
    raise exception 'Account is not active' using errcode = '42501';
  end if;
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'Return date must be after pickup date';
  end if;
  if p_start < v_today then raise exception 'Pickup date cannot be in the past'; end if;
  v_days := p_end - p_start;
  if v_days > 180 then raise exception 'Rentals longer than 180 days require a custom agreement'; end if;
  if coalesce(trim(p_pickup), '') = '' or coalesce(trim(p_return), '') = '' then
    raise exception 'Pickup and return locations are required';
  end if;

  select * into v_bike from public.motorcycles where id = p_motorcycle_id and is_published and is_active;
  if not found then raise exception 'This motorcycle is not available for booking'; end if;

  -- Serialise concurrent requests on this bike so the check + insert is atomic.
  perform pg_advisory_xact_lock(hashtextextended(p_motorcycle_id::text, 0));
  if not public.is_motorcycle_available(p_motorcycle_id, p_start, p_end) then
    raise exception 'This motorcycle is already reserved for the selected dates' using errcode = '23P01';
  end if;

  select * into v_price from public.calc_rental_price(p_motorcycle_id, v_days);

  insert into public.bookings (
    customer_id, motorcycle_id, start_date, end_date, pickup_location, return_location,
    rental_days, daily_rate, subtotal, deposit_amount, total_price, customer_notes, expires_at
  ) values (
    v_user, p_motorcycle_id, p_start, p_end, trim(p_pickup), trim(p_return),
    v_days, v_price.daily_rate, v_price.subtotal, v_price.deposit, v_price.subtotal + v_price.deposit,
    nullif(trim(p_notes), ''),
    now() + make_interval(hours => public.setting_numeric('booking.pending_expiry_hours', 24)::int)
  ) returning id, booking_reference into v_id, v_ref;

  insert into public.booking_status_history (booking_id, old_status, new_status, changed_by, notes)
  values (v_id, null, 'pending', v_user, 'Booking request submitted');

  perform public.notify_user(v_user, 'Booking request submitted',
    'Your request ' || v_ref || ' for ' || v_bike.brand || ' ' || v_bike.model || ' is awaiting approval.',
    'booking_submitted', '/my-bookings/' || v_id, v_id);
  perform public.notify_admins('New booking request',
    v_ref || ': ' || v_bike.brand || ' ' || v_bike.model || ', ' || p_start || ' → ' || p_end,
    'booking_request', '/admin/bookings/' || v_id, v_id);
  return v_id;
end $$;

-- ---------- Booking state machine -----------------------------------
create or replace function public.booking_transition_allowed(p_old public.booking_status, p_new public.booking_status)
returns boolean language sql immutable as $$
  select (p_old, p_new) in (
    ('pending','approved'), ('pending','rejected'), ('pending','cancelled'), ('pending','expired'),
    ('approved','confirmed'), ('approved','cancelled'), ('approved','expired'),
    ('confirmed','active'), ('confirmed','cancelled'),
    ('active','completed')
  )
$$;

-- Internal (no auth check): used by public RPCs, payment trigger and cron.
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
    where id = p_booking;   -- exclusion constraint may raise 23P01 here on approval

  insert into public.booking_status_history (booking_id, old_status, new_status, changed_by, notes)
  values (p_booking, b.status, p_new, p_actor, p_notes);

  -- Customer notifications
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

  -- Owner payout on completion (idempotent via unique booking_id)
  if p_new = 'completed' and v_bike.owner_id is not null then
    v_gross := b.subtotal;
    v_commission := public._commission_for(v_bike.owner_id, v_gross, b.start_date);
    insert into public.owner_payouts (owner_id, booking_id, gross_revenue, commission_amount, owner_amount)
    values (v_bike.owner_id, b.id, v_gross, v_commission, v_gross - v_commission)
    on conflict (booking_id) do nothing;
  end if;

  if p_new = 'completed' then
    -- After-rental: bike may now go back to the pool (status derived by trigger).
    null;
  end if;
end $$;

revoke all on function public._apply_booking_status(uuid, public.booking_status, uuid, text) from public, anon, authenticated;

create or replace function public.transition_booking(
  p_booking uuid, p_new public.booking_status, p_notes text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;

  if p_new in ('cancelled') and b.customer_id = auth.uid() and b.status in ('pending','approved') then
    null; -- customers may withdraw their own unpaid booking
  elsif p_new = 'confirmed' then
    raise exception 'A booking is confirmed automatically once the required payment is recorded';
  elsif p_new in ('expired') then
    raise exception 'Expiry is handled automatically';
  else
    perform public.require_perm('bookings');
  end if;

  if p_new in ('rejected','cancelled') and coalesce(trim(p_notes), '') = '' then
    raise exception 'A reason is required';
  end if;

  begin
    perform public._apply_booking_status(p_booking, p_new, auth.uid(), nullif(trim(p_notes), ''));
  exception when exclusion_violation then
    raise exception 'Cannot approve: dates overlap with another reservation for this motorcycle' using errcode = '23P01';
  end;
end $$;

create or replace function public.set_booking_admin_notes(p_booking uuid, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_perm('bookings');
  update public.bookings set admin_notes = nullif(trim(p_notes), '') where id = p_booking;
end $$;

-- ---------- Payments -------------------------------------------------
create or replace function public.required_upfront(p_total numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select ceil(p_total * public.setting_numeric('booking.min_upfront_percent', 50) / 100)
$$;

create or replace function public.recalc_booking_payment(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_paid numeric; v_refunded numeric; v_net numeric;
  v_ps public.booking_payment_status;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then return; end if;
  select coalesce(sum(amount) filter (where kind = 'payment'), 0),
         coalesce(sum(amount) filter (where kind = 'refund'), 0)
    into v_paid, v_refunded
    from public.payments where booking_id = p_booking and status = 'paid';
  v_net := v_paid - v_refunded;
  v_ps := case
    when v_refunded > 0 and v_net <= 0 then 'refunded'
    when v_net >= b.total_price then 'paid'
    when v_net > 0 then 'partial'
    else 'unpaid' end;
  if v_ps is distinct from b.payment_status then
    update public.bookings set payment_status = v_ps where id = p_booking;
  end if;
  -- Required payment reached => confirm (only from APPROVED, i.e. still holding the dates).
  if b.status = 'approved' and v_net >= public.required_upfront(b.total_price) then
    perform public._apply_booking_status(p_booking, 'confirmed', null, 'Required payment received');
  end if;
end $$;

create or replace function public.trg_payment_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
begin
  perform public.recalc_booking_payment(new.booking_id);
  select * into b from public.bookings where id = new.booking_id;
  if tg_op = 'INSERT' and new.status = 'awaiting_review' then
    perform public.notify_admins('Payment requires review',
      b.booking_reference || ': payment proof submitted for IDR ' || new.amount,
      'payment_review', '/admin/payments', new.id);
  end if;
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status is distinct from 'paid') then
    perform public.notify_user(b.customer_id,
      case new.kind when 'refund' then 'Refund recorded' else 'Payment confirmed' end,
      b.booking_reference || ': IDR ' || new.amount || case new.kind when 'refund' then ' refunded.' else ' received.' end,
      'payment_confirmed', '/my-bookings/' || b.id, new.id);
  end if;
  return new;
end $$;
create trigger payments_after_change after insert or update on public.payments
  for each row execute function public.trg_payment_changed();

-- Manual payment recorded by staff/admin (cash / bank transfer) => verified immediately.
create or replace function public.record_manual_payment(
  p_booking uuid, p_amount numeric, p_method public.payment_method,
  p_reference text default null, p_notes text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; b public.bookings;
begin
  perform public.require_perm('payments');
  if p_method = 'online' then raise exception 'Online payments are created by the payment gateway integration'; end if;
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;
  if b.status in ('rejected','cancelled','expired') then raise exception 'Cannot record a payment on a % booking', b.status; end if;
  insert into public.payments (booking_id, amount, method, status, transaction_reference, provider, notes, recorded_by, paid_at)
  values (p_booking, p_amount, p_method, 'paid', nullif(trim(p_reference), ''), 'manual', nullif(trim(p_notes), ''), auth.uid(), now())
  returning id into v_id;
  return v_id;
end $$;

-- Customer uploads proof of a bank transfer => awaits staff verification.
create or replace function public.submit_payment_proof(
  p_booking uuid, p_amount numeric, p_reference text default null, p_proof_path text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; b public.bookings;
begin
  select * into b from public.bookings where id = p_booking and customer_id = auth.uid();
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('approved','confirmed','active') then raise exception 'Payment can only be submitted for an approved booking'; end if;
  insert into public.payments (booking_id, amount, method, status, transaction_reference, provider, recorded_by)
  values (p_booking, p_amount, 'bank_transfer', 'awaiting_review', nullif(trim(p_reference), ''), null, auth.uid())
  returning id into v_id;
  if p_proof_path is not null then
    -- path must live in the caller's own folder
    if split_part(p_proof_path, '/', 1) <> auth.uid()::text then raise exception 'Invalid file path'; end if;
    insert into public.attachments (related_type, related_id, bucket, file_url, file_type, label, uploaded_by)
    values ('payment', v_id, 'booking-documents', p_proof_path, 'image/*', 'payment_proof', auth.uid());
  end if;
  return v_id;
end $$;

create or replace function public.review_payment(p_payment uuid, p_approve boolean, p_notes text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  perform public.require_perm('payments');
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'Payment not found'; end if;
  if p.status <> 'awaiting_review' then raise exception 'Payment is not awaiting review'; end if;
  update public.payments set
      status = case when p_approve then 'paid' else 'rejected' end,
      paid_at = case when p_approve then now() else null end,
      notes = coalesce(nullif(trim(p_notes), ''), notes),
      recorded_by = auth.uid()
    where id = p_payment;
end $$;

create or replace function public.record_refund(p_booking uuid, p_amount numeric, p_method public.payment_method, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_net numeric;
begin
  if not public.is_admin() then raise exception 'Only administrators can issue refunds' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  select coalesce(sum(case kind when 'payment' then amount else -amount end), 0) into v_net
    from public.payments where booking_id = p_booking and status = 'paid';
  if p_amount > v_net then raise exception 'Refund exceeds the amount paid (%).', v_net; end if;
  insert into public.payments (booking_id, kind, amount, method, status, provider, notes, recorded_by, paid_at)
  values (p_booking, 'refund', p_amount, p_method, 'paid', 'manual', p_reason, auth.uid(), now())
  returning id into v_id;
  return v_id;
end $$;

-- ---------- Owner payout notifications ------------------------------
create or replace function public.trg_payout_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.payout_status = 'paid' and (tg_op = 'INSERT' or old.payout_status is distinct from 'paid') then
    perform public.notify_user(new.owner_id, 'Payout recorded',
      'A payout of IDR ' || new.owner_amount || ' has been recorded.', 'owner_payout', '/owner/earnings', new.id);
  end if;
  return new;
end $$;
create trigger owner_payouts_after_change after insert or update on public.owner_payouts
  for each row execute function public.trg_payout_changed();

-- ---------- Service records -----------------------------------------
create or replace function public.trg_service_record_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_bike public.motorcycles;
begin
  select * into v_bike from public.motorcycles where id = new.motorcycle_id;
  if new.mileage is not null and new.mileage > v_bike.mileage then
    update public.motorcycles set mileage = new.mileage where id = new.motorcycle_id;
  end if;
  perform public.notify_user(v_bike.owner_id, 'Maintenance performed',
    initcap(replace(new.service_type::text, '_', ' ')) || ' on ' || v_bike.brand || ' ' || v_bike.model || '.',
    'maintenance_performed', '/owner/fleet/' || v_bike.id, new.id);
  return new;
end $$;
create trigger service_records_after_insert after insert on public.service_records
  for each row execute function public.trg_service_record_created();

create or replace function public.set_motorcycle_maintenance(p_moto uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_perm('maintenance');
  update public.motorcycles set maintenance_mode = p_on where id = p_moto;
  if not found then raise exception 'Motorcycle not found'; end if;
end $$;

-- ---------- Scheduled job (called by Vercel cron via service role / pg_cron)
create or replace function public.run_scheduled_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record; v_exp int := 0; v_today date := (now() at time zone 'Asia/Makassar')::date; v_n int := 0;
begin
  -- 1) Expire unreviewed / unpaid reservations so they never block a bike indefinitely.
  for r in select id, status from public.bookings
            where status in ('pending','approved') and expires_at is not null and expires_at < now() loop
    perform public._apply_booking_status(r.id, 'expired', null,
      case r.status when 'pending' then 'Not reviewed in time' else 'Payment not received in time' end);
    v_exp := v_exp + 1;
  end loop;

  -- 2) Pickup reminders (tomorrow) – once per booking.
  insert into public.notifications (user_id, title, message, notification_type, link, related_id)
  select b.customer_id, 'Rental starts soon', b.booking_reference || ' starts on ' || b.start_date || '.',
         'rental_approaching', '/my-bookings/' || b.id, b.id
    from public.bookings b
   where b.status = 'confirmed' and b.start_date between v_today and v_today + 1
     and not exists (select 1 from public.notifications n where n.related_id = b.id and n.notification_type = 'rental_approaching');

  -- 3) Overdue rentals – customer + admins, once per booking.
  insert into public.notifications (user_id, title, message, notification_type, link, related_id)
  select b.customer_id, 'Rental overdue', b.booking_reference || ' was due back on ' || b.end_date || '. Please return the motorcycle or contact us.',
         'rental_overdue', '/my-bookings/' || b.id, b.id
    from public.bookings b
   where b.status = 'active' and b.end_date < v_today
     and not exists (select 1 from public.notifications n where n.user_id = b.customer_id and n.related_id = b.id and n.notification_type = 'rental_overdue');
  insert into public.notifications (user_id, title, message, notification_type, link, related_id)
  select p.id, 'Rental overdue', b.booking_reference || ' is overdue (due ' || b.end_date || ').',
         'rental_overdue', '/admin/bookings/' || b.id, b.id
    from public.bookings b cross join public.profiles p
   where b.status = 'active' and b.end_date < v_today and p.role = 'admin' and p.is_active
     and not exists (select 1 from public.notifications n where n.user_id = p.id and n.related_id = b.id and n.notification_type = 'rental_overdue');

  -- 4) Service due reminders (date within 7 days or mileage within 200 km) – owner + admins.
  with due as (
    select distinct on (s.motorcycle_id) s.id as record_id, m.id as moto_id, m.owner_id, m.brand, m.model, m.plate_number
      from public.service_records s join public.motorcycles m on m.id = s.motorcycle_id
     where m.is_active
       and ((s.next_service_date is not null and s.next_service_date <= v_today + 7)
         or (s.next_service_mileage is not null and m.mileage >= s.next_service_mileage - 200))
     order by s.motorcycle_id, s.service_date desc, s.created_at desc
  ), ins_owner as (
    insert into public.notifications (user_id, title, message, notification_type, link, related_id)
    select d.owner_id, 'Service due', d.brand || ' ' || d.model || ' (' || d.plate_number || ') is due for service.',
           'service_due', '/owner/fleet/' || d.moto_id, d.record_id
      from due d where d.owner_id is not null
       and not exists (select 1 from public.notifications n where n.user_id = d.owner_id and n.related_id = d.record_id and n.notification_type = 'service_due')
    returning 1
  )
  insert into public.notifications (user_id, title, message, notification_type, link, related_id)
  select p.id, 'Service due', d.brand || ' ' || d.model || ' (' || d.plate_number || ') is due for service.',
         'service_due', '/admin/fleet/' || d.moto_id, d.record_id
    from due d cross join public.profiles p
   where p.role = 'admin' and p.is_active
     and not exists (select 1 from public.notifications n where n.user_id = p.id and n.related_id = d.record_id and n.notification_type = 'service_due');

  -- 5) Re-derive statuses (a reservation may have entered its rental period today).
  for r in select id from public.motorcycles loop
    perform public.refresh_motorcycle_status(r.id);
    v_n := v_n + 1;
  end loop;

  return jsonb_build_object('expired_bookings', v_exp, 'motorcycles_refreshed', v_n);
end $$;
revoke all on function public.run_scheduled_jobs() from public, anon, authenticated;

-- >>> 20261201000003_rls_storage.sql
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

-- >>> 20261201000004_extensions_and_helpers.sql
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

-- >>> 20261202000005_offline_bookings.sql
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

-- >>> demo-accounts-and-seed.sql
-- =====================================================================
-- DEMO ACCOUNTS & HYBRID FLEET SEED DATA (clearly flagged as DEMO)
-- Password for ALL 4 demo accounts:  DraiiveDemo123!
--   Admin    : admin@draiive.id
--   Owner    : owner@draiive.id
--   Staff    : staff@draiive.id
--   Customer : customer@draiive.id
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  v_admin    uuid := '11111111-1111-4111-8111-111111111111';
  v_owner    uuid := '22222222-2222-4222-8222-222222222222';
  v_staff    uuid := '33333333-3333-4333-8333-333333333333';
  v_customer uuid := '44444444-4444-4444-8444-444444444444';
  v_pw       text := extensions.crypt('DraiiveDemo123!', extensions.gen_salt('bf'));
  v_bike_co  uuid;
  v_bike_own uuid;
  v_bk_done  uuid;
  v_bk_pend  uuid;
  u          record;
begin
  -- 1) Create demo auth.users + auth.identities (email already confirmed)
  for u in
    select * from (values
      (v_admin,    'admin@draiive.id',    'Made Wijaya (Demo Admin)',    '+62 812 3456 0001'),
      (v_owner,    'owner@draiive.id',    'Kadek Surya (Demo Owner)',    '+62 812 3456 0002'),
      (v_staff,    'staff@draiive.id',    'Putu Dharma (Demo Staff)',    '+62 812 3456 0003'),
      (v_customer, 'customer@draiive.id', 'Alex Rivera (Demo Customer)', '+62 812 3456 0004')
    ) as t(id, email, full_name, phone)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
      u.email, v_pw, now(),
      '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', u.full_name, 'phone', u.phone),
      now(), now()
    )
    on conflict (id) do nothing;

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
      'email', now(), now(), now()
    )
    on conflict do nothing;
  end loop;

  -- 2) Assign roles & staff permissions on public.profiles
  update public.profiles set role = 'admin', full_name = 'Made Wijaya (Demo Admin)', phone = '+62 812 3456 0001' where id = v_admin;
  update public.profiles set role = 'owner', full_name = 'Kadek Surya (Demo Owner)', phone = '+62 812 3456 0002' where id = v_owner;
  update public.profiles
     set role = 'staff',
         full_name = 'Putu Dharma (Demo Staff)',
         phone = '+62 812 3456 0003',
         staff_permissions = array['bookings','fleet_register','maintenance','complaints','inspections','payments']
   where id = v_staff;
  update public.profiles set role = 'customer', full_name = 'Alex Rivera (Demo Customer)', phone = '+62 812 3456 0004' where id = v_customer;

  -- 3) Active commission agreement for the demo external owner (25% Draiive commission)
  if not exists (select 1 from public.owner_agreements where owner_id = v_owner and status = 'active') then
    insert into public.owner_agreements (owner_id, commission_type, commission_value, agreement_start, status, notes)
    values (v_owner, 'percentage', 25, (now() at time zone 'Asia/Makassar')::date - 30, 'active', 'Demo hybrid partner agreement (25% Draiive / 75% Owner)');
  end if;

  -- 4) Demo motorcycles (4 company-owned + 2 externally owned by demo owner)
  insert into public.motorcycles
    (ownership_type, owner_id, brand, model, year, plate_number, category, engine_capacity, transmission, color, mileage,
     description, features, daily_price, weekly_price, monthly_price, deposit_amount, is_published, is_demo, created_by)
  values
    ('company', null, 'Honda', 'PCX 160', 2023, 'DEMO DK 1001 AA', 'scooter', 160, 'automatic', 'Matte Grey', 8200,
     'Smooth, economical and comfortable — the all-round choice for exploring Canggu, Ubud and beyond.',
     array['ABS','Keyless start','USB charging','Under-seat storage'], 150000, 900000, 3200000, 1000000, true, true, v_admin),
    ('company', null, 'Honda', 'Vario 125', 2022, 'DEMO DK 1003 AA', 'scooter', 125, 'automatic', 'White', 15400,
     'Lightweight and easy to handle — a great first scooter for city riding.',
     array['Fuel efficient','Easy handling','Under-seat storage'], 90000, 550000, 1900000, 500000, true, true, v_admin),
    ('company', null, 'Kawasaki', 'W175', 2022, 'DEMO DK 1005 AA', 'cruiser', 177, 'manual', 'Ebony', 9800,
     'Retro-styled single-cylinder classic with a relaxed riding position.',
     array['Classic styling','Easy torque','Chrome details'], 180000, 1100000, 3900000, 1500000, true, true, v_admin),
    ('company', null, 'Royal Enfield', 'Himalayan 411', 2021, 'DEMO DK 1006 AA', 'trail', 411, 'manual', 'Granite Black', 18700,
     'Go-anywhere adventure tourer built for mountain roads and long days in the saddle.',
     array['Long-travel suspension','Luggage rack','Tall seat'], 350000, 2200000, 7800000, 3000000, true, true, v_admin),
    ('external', v_owner, 'Yamaha', 'NMAX 155', 2023, 'DEMO DK 1002 AA', 'scooter', 155, 'automatic', 'Midnight Black', 11500,
     'Sporty scooter with a roomy seat and strong low-end torque, ideal for two-up riding.',
     array['ABS','Smart key','LED lights','Traction control'], 160000, 950000, 3400000, 1000000, true, true, v_admin),
    ('external', v_owner, 'Honda', 'ADV 160', 2024, 'DEMO DK 1004 AA', 'adventure', 160, 'automatic', 'Pearl Red', 3100,
     'Adventure-styled scooter with long-travel suspension for rougher Bali roads.',
     array['ABS','Ride modes','Tall windscreen','Keyless start'], 200000, 1200000, 4300000, 1500000, true, true, v_admin)
  on conflict do nothing;

  select id into v_bike_co  from public.motorcycles where plate_number = 'DEMO DK 1001 AA';
  select id into v_bike_own from public.motorcycles where plate_number = 'DEMO DK 1002 AA';

  -- 5) Sample maintenance records (including an upcoming service reminder)
  if v_bike_own is not null and not exists (select 1 from public.service_records where motorcycle_id = v_bike_own) then
    insert into public.service_records
      (motorcycle_id, service_type, description, service_date, mileage, cost, service_provider, next_service_date, next_service_mileage, created_by)
    values
      (v_bike_own, 'oil_change', 'Synthetic engine oil & gear oil replacement, air filter check.',
       (now() at time zone 'Asia/Makassar')::date - 20, 11200, 135000, 'Yamaha Flagship Bali',
       (now() at time zone 'Asia/Makassar')::date + 10, 12000, v_staff);
  end if;

  if v_bike_co is not null and not exists (select 1 from public.service_records where motorcycle_id = v_bike_co) then
    insert into public.service_records
      (motorcycle_id, service_type, description, service_date, mileage, cost, service_provider, next_service_date, next_service_mileage, created_by)
    values
      (v_bike_co, 'full_service', 'Full 8,000 km inspection, brake fluid flush and CVT cleaning.',
       (now() at time zone 'Asia/Makassar')::date - 14, 8000, 280000, 'AHASS Canggu',
       (now() at time zone 'Asia/Makassar')::date + 75, 11000, v_admin);
  end if;

  -- 6) Sample completed rental on the external owner's bike (populates Owner Earnings & Payouts)
  if v_bike_own is not null and not exists (select 1 from public.bookings where motorcycle_id = v_bike_own) then
    insert into public.bookings
      (customer_id, motorcycle_id, start_date, end_date, pickup_location, return_location,
       rental_days, daily_rate, subtotal, deposit_amount, total_price, status, payment_status, customer_notes)
    values
      (v_customer, v_bike_own,
       (now() at time zone 'Asia/Makassar')::date - 10, (now() at time zone 'Asia/Makassar')::date - 5,
       'Canggu (Draiive hub)', 'Canggu (Draiive hub)',
       5, 160000, 800000, 1000000, 1800000, 'confirmed', 'paid', 'Demo completed rental')
    returning id into v_bk_done;

    insert into public.payments (booking_id, amount, method, status, provider, transaction_reference, recorded_by, paid_at)
    values (v_bk_done, 1800000, 'bank_transfer', 'paid', 'manual', 'DEMO-TRX-001', v_admin, now() - interval '10 days');

    perform public._apply_booking_status(v_bk_done, 'active', v_staff, 'Demo handover');
    perform public._apply_booking_status(v_bk_done, 'completed', v_staff, 'Demo return — clean condition');

    insert into public.inspections (motorcycle_id, booking_id, inspection_type, mileage, fuel_level, condition_notes, performed_by)
    values (v_bike_own, v_bk_done, 'after_rental', 11500, 90, 'Clean return, tires and brakes in great shape.', v_staff);
  end if;

  -- 7) Sample PENDING booking request on a company bike (ready for Admin to approve/reject!)
  if v_bike_co is not null and not exists (select 1 from public.bookings where motorcycle_id = v_bike_co) then
    insert into public.bookings
      (customer_id, motorcycle_id, start_date, end_date, pickup_location, return_location,
       rental_days, daily_rate, subtotal, deposit_amount, total_price, status, payment_status, customer_notes, expires_at)
    values
      (v_customer, v_bike_co,
       (now() at time zone 'Asia/Makassar')::date + 3, (now() at time zone 'Asia/Makassar')::date + 6,
       'Ngurah Rai Airport (DPS)', 'Canggu (Draiive hub)',
       3, 150000, 450000, 1000000, 1450000, 'pending', 'unpaid', 'Two medium helmets please.', now() + interval '24 hours')
    returning id into v_bk_pend;

    insert into public.booking_status_history (booking_id, old_status, new_status, changed_by, notes)
    values (v_bk_pend, null, 'pending', v_customer, 'Booking request submitted');
  end if;
end $$;
