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
