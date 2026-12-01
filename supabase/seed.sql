-- =====================================================================
-- DEMO SEED DATA  (clearly flagged: motorcycles.is_demo = true)
-- Company-owned demo bikes only; no photos are inserted (upload real photos in /admin/fleet).
-- Demo bikes use plates prefixed "DEMO" so they can never be confused with real vehicles.
-- Remove them any time:  update public.motorcycles set is_published = false, is_active = false where is_demo;
-- =====================================================================
insert into public.motorcycles
  (ownership_type, brand, model, year, plate_number, category, engine_capacity, transmission, color, mileage,
   description, features, daily_price, weekly_price, monthly_price, deposit_amount, is_published, is_demo)
values
  ('company','Honda','PCX 160',2023,'DEMO DK 1001 AA','scooter',160,'automatic','Matte Grey',8200,
   'Smooth, economical and comfortable — the all-round choice for exploring Canggu, Ubud and beyond.',
   array['ABS','Keyless start','USB charging','Under-seat storage'], 150000, 900000, 3200000, 1000000, true, true),
  ('company','Yamaha','NMAX 155',2023,'DEMO DK 1002 AA','scooter',155,'automatic','Midnight Black',11500,
   'Sporty scooter with a roomy seat and strong low-end torque, ideal for two-up riding.',
   array['ABS','Smart key','LED lights','Traction control'], 160000, 950000, 3400000, 1000000, true, true),
  ('company','Honda','Vario 125',2022,'DEMO DK 1003 AA','scooter',125,'automatic','White',15400,
   'Lightweight and easy to handle — a great first scooter for city riding.',
   array['Fuel efficient','Easy handling','Under-seat storage'], 90000, 550000, 1900000, 500000, true, true),
  ('company','Honda','ADV 160',2024,'DEMO DK 1004 AA','adventure',160,'automatic','Pearl Red',3100,
   'Adventure-styled scooter with long-travel suspension for rougher Bali roads.',
   array['ABS','Ride modes','Tall windscreen','Keyless start'], 200000, 1200000, 4300000, 1500000, true, true),
  ('company','Kawasaki','W175',2022,'DEMO DK 1005 AA','cruiser',177,'manual','Ebony',9800,
   'Retro-styled single-cylinder classic with a relaxed riding position.',
   array['Classic styling','Easy torque','Chrome details'], 180000, 1100000, 3900000, 1500000, true, true),
  ('company','Royal Enfield','Himalayan 411',2021,'DEMO DK 1006 AA','trail',411,'manual','Granite Black',18700,
   'Go-anywhere adventure tourer built for mountain roads and long days in the saddle.',
   array['Long-travel suspension','Luggage rack','Tall seat'], 350000, 2200000, 7800000, 3000000, true, true);
