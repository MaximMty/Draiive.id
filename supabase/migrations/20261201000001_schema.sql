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
