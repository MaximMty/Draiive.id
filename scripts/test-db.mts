/**
 * Database test harness. Applies every migration to an in-memory Postgres (PGlite) with
 * minimal Supabase stubs (auth schema, roles, storage) and exercises the business rules and RLS.
 *   npm run test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function ok(cond: unknown, name: string) {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.error(`  ✗ ${name}`); }
}

const db = await PGlite.create({ extensions: { btree_gist } });

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
  grant usage on schema public, auth, storage to anon, authenticated;
`);

const dir = join(process.cwd(), "supabase", "migrations");
for (const f of readdirSync(dir).sort()) {
  try {
    await db.exec(readFileSync(join(dir, f), "utf8"));
    console.log(`applied ${f}`);
  } catch (e) {
    console.error(`FAILED ${f}:`, (e as Error).message);
    process.exit(1);
  }
}

type Row = Record<string, unknown>;
async function as<T = Row>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${uid ? "authenticated" : "anon"};`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
async function fails(uid: string | null, sql: string, params: unknown[] = []) {
  try { await as(uid, sql, params); return false; } catch { return true; }
}
async function sudo<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  return (await db.query<T>(sql, params)).rows;
}

async function mkUser(email: string, name: string) {
  const r = await sudo<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, jsonb_build_object('full_name', $2::text, 'role', 'admin')) returning id`,
    [email, name],
  );
  return r[0].id;
}

console.log("\nSetup");
const admin = await mkUser("admin@t.io", "Ada Admin");
const staff = await mkUser("staff@t.io", "Sam Staff");
const ownerA = await mkUser("a@t.io", "Olga Owner");
const ownerB = await mkUser("b@t.io", "Bob Owner");
const cust1 = await mkUser("c1@t.io", "Cleo Customer");
const cust2 = await mkUser("c2@t.io", "Dan Customer");
await sudo(`update public.profiles set role='admin' where id=$1`, [admin]);
await sudo(`update public.profiles set role='staff', staff_permissions=array['bookings','payments','inspections','maintenance','complaints'] where id=$1`, [staff]);
await sudo(`update public.profiles set role='owner' where id = any($1::uuid[])`, [[ownerA, ownerB]]);

const prof = await sudo<{ role: string }>(`select role from public.profiles where id=$1`, [cust1]);
ok(prof[0].role === "customer", "signup metadata cannot grant a role (new user is customer)");

console.log("\nPrivilege escalation");
ok(await fails(cust1, `update public.profiles set role='admin' where id='${cust1}'`), "customer cannot change own role (column grant)");
ok(await fails(ownerA, `select public.admin_update_user('${ownerA}','admin','{}',true)`), "owner cannot call admin_update_user");
ok(await fails(cust1, `insert into public.motorcycles (ownership_type,brand,model,year,plate_number,engine_capacity,daily_price) values ('company','x','y',2020,'Z 1',100,1)`), "customer cannot register motorcycles");

console.log("\nFleet registration");
const t = "'company','Honda','PCX',2023,'DK 1 A','scooter',160,'automatic'";
const bikeCo = (await as<{ id: string }>(admin,
  `insert into public.motorcycles (ownership_type,brand,model,year,plate_number,category,engine_capacity,transmission,daily_price,weekly_price,deposit_amount,is_published)
   values ('company','Honda','PCX',2023,'DK 1 A','scooter',160,'automatic',150000,900000,1000000,true) returning id`))[0].id;
const bikeA = (await as<{ id: string }>(admin,
  `insert into public.motorcycles (ownership_type,owner_id,brand,model,year,plate_number,engine_capacity,daily_price,deposit_amount,is_published)
   values ('external','${ownerA}','Yamaha','NMAX',2022,'DK 2 A',155,160000,1000000,true) returning id`))[0].id;
void t;
ok(!!bikeCo && !!bikeA, "admin registers company and external-owner motorcycles");
ok(await fails(admin, `insert into public.motorcycles (ownership_type,brand,model,year,plate_number,engine_capacity,daily_price) values ('company','a','b',2020,'DK 3 A',100,1000), ('company','a','b',2020,'dk3a',100,1000)`), "duplicate plate (normalised) rejected");
ok(await fails(admin, `insert into public.motorcycles (ownership_type,owner_id,brand,model,year,plate_number,engine_capacity,daily_price) values ('company','${ownerA}','a','b',2020,'DK 9 A',100,1000)`), "company bike cannot have an owner");

console.log("\nRLS: visibility");
ok((await as(ownerA, `select id from public.motorcycles`)).length === 1, "owner A sees only their own motorcycle");
ok((await as(ownerB, `select id from public.motorcycles`)).length === 0, "owner B sees none of A's motorcycles");
ok((await as(null, `select id from public.public_motorcycles`)).length === 2, "anonymous sees published bikes through the public view");
ok(await fails(null, `select * from public.motorcycles`), "anonymous cannot read the motorcycles table (plates/owners)");
ok(await fails(null, `select * from public.bookings`), "anonymous cannot read bookings");

console.log("\nBooking flow");
const start = "(current_date + 5)"; const end = "(current_date + 8)";
const b1 = (await as<{ id: string }>(cust1, `select public.create_booking_request('${bikeA}', ${start}, ${end}, 'Canggu', 'Canggu', null) as id`))[0].id;
const b1row = (await sudo<Row>(`select * from public.bookings where id=$1`, [b1]))[0];
ok(b1row.status === "pending" && Number(b1row.subtotal) === 480000 && Number(b1row.total_price) === 1480000, "request is PENDING with server-calculated price");
const b2 = (await as<{ id: string }>(cust2, `select public.create_booking_request('${bikeA}', ${start}, ${end}, 'Ubud', 'Ubud', null) as id`))[0].id;
ok(!!b2, "two pending requests for the same dates can coexist (pending doesn't block)");
ok(await fails(cust1, `select public.create_booking_request('${bikeA}', current_date - 1, current_date + 2, 'x', 'x')`), "past pickup date rejected");
ok(await fails(cust1, `update public.bookings set status='confirmed' where id='${b1}'`), "customer cannot update bookings directly");
ok(await fails(cust1, `insert into public.bookings (customer_id,motorcycle_id,start_date,end_date,pickup_location,return_location,rental_days,daily_rate,subtotal,total_price) values ('${cust1}','${bikeA}',current_date+20,current_date+21,'a','a',1,1,1,1)`), "customer cannot insert bookings directly");
ok(await fails(cust1, `select public.transition_booking('${b1}','approved')`), "customer cannot approve own booking");
ok(await fails(ownerA, `select public.transition_booking('${b1}','approved')`), "owner cannot approve bookings");
await as(admin, `select public.transition_booking('${b1}','approved')`);
ok(true, "admin approves first booking");
ok(await fails(admin, `select public.transition_booking('${b2}','approved')`), "second overlapping approval is rejected (DB exclusion constraint)");
ok(await fails("00000000-0000-0000-0000-000000000000", `select 1/0`), "sanity: failing query detected");
ok(await fails(cust2, `select public.create_booking_request('${bikeA}', ${start}, ${end}, 'x', 'x')`), "new request on reserved dates rejected");
ok(await fails(admin, `update public.bookings set status='confirmed' where id='${b2}'`), "even admin has no direct UPDATE path on bookings");
// raw constraint check as superuser
let raw = false;
try {
  await sudo(`insert into public.bookings (customer_id,motorcycle_id,start_date,end_date,pickup_location,return_location,rental_days,daily_rate,subtotal,total_price,status)
    values ('${cust2}','${bikeA}',${start},${end},'a','a',3,1,3,3,'confirmed')`);
} catch { raw = true; }
ok(raw, "exclusion constraint blocks overlapping confirmed rows even for raw SQL");
ok((await as(cust1, `select id from public.bookings`)).length === 1, "customer sees only own bookings");
ok((await as(cust2, `select id from public.bookings where id='${b1}'`)).length === 0, "customer cannot read another customer's booking by id");
ok((await as(ownerA, `select id from public.bookings`)).length === 0, "owner cannot read bookings table");
ok((await as(ownerB, `select * from public.owner_rentals`)).length === 0, "owner B sees no rentals of A's bike");

console.log("\nPayments & status");
ok(await fails(cust1, `select public.record_manual_payment('${b1}', 800000, 'cash')`), "customer cannot record manual payments");
await as(staff, `select public.record_manual_payment('${b1}', 500000, 'cash')`);
let st = (await sudo<Row>(`select status, payment_status from public.bookings where id=$1`, [b1]))[0];
ok(st.status === "approved" && st.payment_status === "partial", "partial payment below threshold keeps booking APPROVED");
await as(staff, `select public.record_manual_payment('${b1}', 300000, 'bank_transfer', 'TRX1')`);
st = (await sudo<Row>(`select status, payment_status from public.bookings where id=$1`, [b1]))[0];
ok(st.status === "confirmed", "required payment reached => booking CONFIRMED automatically");
ok((await as(ownerA, `select * from public.owner_rentals`)).length === 1, "owner A sees the confirmed rental via owner view");
ok((await as(ownerA, `select customer_first_name from public.owner_rentals`))[0].customer_first_name === "Cleo", "owner sees first name only");
ok((await as(ownerA, `select * from public.payments`)).length === 0, "owner cannot read payments");
ok(await fails(ownerA, `select * from public.audit_log`) || (await as(ownerA, `select * from public.audit_log`)).length === 0, "owner cannot read audit log");
ok((await as(ownerA, `select * from public.notifications where notification_type='owner_booking_confirmed'`)).length === 1, "owner notified when bike is booked");

await as(staff, `select public.transition_booking('${b1}','active')`);
ok((await sudo<Row>(`select status from public.motorcycles where id=$1`, [bikeA]))[0].status === "rented", "bike status RENTED while rental active");
await as(staff, `select public.transition_booking('${b1}','completed')`);
const payout = (await as<Row>(ownerA, `select * from public.owner_payouts`));
ok(payout.length === 1 && Number(payout[0].commission_amount) === 144000 && Number(payout[0].owner_amount) === 336000, "default 30% commission applied to payout (480k → 144k / 336k)");
ok((await as(ownerB, `select * from public.owner_payouts`)).length === 0, "owner B cannot see A's payouts");

console.log("\nCommission agreements");
await as(admin, `insert into public.owner_agreements (owner_id, commission_type, commission_value, agreement_start) values ('${ownerB}','percentage',20,current_date - 10)`);
ok(await fails(admin, `insert into public.owner_agreements (owner_id, commission_type, commission_value, agreement_start) values ('${ownerB}','percentage',25,current_date)`), "overlapping active agreements for one owner rejected");
const bikeB = (await as<{ id: string }>(admin, `insert into public.motorcycles (ownership_type,owner_id,brand,model,year,plate_number,engine_capacity,daily_price,is_published) values ('external','${ownerB}','Honda','ADV',2024,'DK 4 B',160,200000,true) returning id`))[0].id;
const b3 = (await as<{ id: string }>(cust2, `select public.create_booking_request('${bikeB}', current_date+1, current_date+3, 'a', 'a') as id`))[0].id;
await as(admin, `select public.transition_booking('${b3}','approved')`);
await as(admin, `select public.record_manual_payment('${b3}', 1000000, 'cash')`);
await as(admin, `select public.transition_booking('${b3}','active')`);
await as(admin, `select public.transition_booking('${b3}','completed')`);
const pB = (await as<Row>(ownerB, `select * from public.owner_payouts`))[0];
ok(Number(pB.commission_amount) === 80000, "owner-specific 20% agreement overrides default (400k → 80k)");
ok((await as(ownerA, `select * from public.owner_agreements`)).length === 0, "owner A cannot read B's agreement");

console.log("\nComplaints & status guard");
const bikeCoBooking = (await as<{ id: string }>(cust1, `select public.create_booking_request('${bikeCo}', current_date+30, current_date+32, 'a','a') as id`))[0].id;
await as(admin, `select public.transition_booking('${bikeCoBooking}','approved')`);
await as(admin, `select public.record_manual_payment('${bikeCoBooking}', 650000, 'cash')`);
const comp = (await as<{ id: string }>(cust1, `insert into public.complaints (motorcycle_id, booking_id, customer_id, category, severity, status, description) values ('${bikeCo}','${bikeCoBooking}','${cust1}','safety','critical','resolved','Brakes feel weak and spongy') returning id`))[0].id;
const cr = (await sudo<Row>(`select severity, status from public.complaints where id=$1`, [comp]))[0];
ok(cr.severity === "medium" && cr.status === "open", "customers cannot self-assign severity/status");
ok(await fails(cust2, `insert into public.complaints (motorcycle_id, customer_id, description) values ('${bikeCo}','${cust2}','not my booking at all')`), "customer cannot file a complaint for a bike they never rented");
await as(staff, `update public.complaints set severity='critical' where id='${comp}'`);
ok((await sudo<Row>(`select status from public.motorcycles where id=$1`, [bikeCo]))[0].status === "maintenance", "critical unresolved complaint forces MAINTENANCE");
await as(staff, `update public.complaints set status='resolved', resolution_notes='Pads replaced' where id='${comp}'`);
ok((await sudo<Row>(`select status from public.motorcycles where id=$1`, [bikeCo]))[0].status === "available", "bike returns to AVAILABLE after resolution");
await as(staff, `select public.set_motorcycle_maintenance('${bikeCo}', true)`);
ok((await sudo<Row>(`select status from public.motorcycles where id=$1`, [bikeCo]))[0].status === "maintenance", "staff can put bike in maintenance via RPC");
ok(await fails(admin, `update public.motorcycles set status='available' where id='${bikeCo}'`) === false &&
   (await sudo<Row>(`select status from public.motorcycles where id=$1`, [bikeCo]))[0].status === "maintenance", "status column cannot be forced directly (derived by trigger)");
await as(staff, `select public.set_motorcycle_maintenance('${bikeCo}', false)`);

console.log("\nOwner read-only on records");
const bikeAServ = (await as<{ id: string }>(staff, `insert into public.service_records (motorcycle_id, service_type, description, service_date, mileage, cost, next_service_date) values ('${bikeA}','oil_change','Oil + filter', current_date, 12000, 90000, current_date + 90) returning id`))[0].id;
ok((await as(ownerA, `select id from public.service_records`)).length === 1, "owner A can read service history");
ok((await as(ownerB, `select id from public.service_records`)).length === 0, "owner B cannot read A's service history");
ok(await fails(ownerA, `update public.service_records set cost = 0 where id='${bikeAServ}'`) || (await sudo<Row>(`select cost from public.service_records where id=$1`, [bikeAServ]))[0].cost == 90000, "owner cannot edit service records");
ok(await fails(ownerA, `insert into public.motorcycles (ownership_type,owner_id,brand,model,year,plate_number,engine_capacity,daily_price) values ('external','${ownerA}','a','b',2020,'DK 7 A',100,1000)`), "owner cannot add motorcycles");
await as(ownerA, `update public.motorcycles set daily_price = 1 where id='${bikeA}'`);
ok(Number((await sudo<Row>(`select daily_price from public.motorcycles where id=$1`, [bikeA]))[0].daily_price) === 160000, "owner cannot change rental prices (RLS blocks update)");
ok((await as(ownerA, `select id from public.service_records where false`)).length === 0, "sanity");

console.log("\nAudit & immutability");
ok(await fails(admin, `delete from public.bookings where id='${b1}'`) || (await sudo(`select 1 from public.bookings where id='${b1}'`)).length === 1, "bookings cannot be deleted");
let delBlocked = false; try { await sudo(`delete from public.payments`); } catch { delBlocked = true; }
ok(delBlocked, "payments cannot be hard-deleted (even by superuser sessions)");
ok((await as(admin, `select id from public.audit_log where entity_type='bookings'`)).length > 0, "booking changes are audited and admin-readable");
let updBlocked = false; try { await sudo(`update public.audit_log set action='x'`); } catch { updBlocked = true; }
ok(updBlocked, "audit log is append-only");

console.log("\nExpiry");
await sudo(`update public.bookings set expires_at = now() - interval '1 hour' where id=$1`, [b2]);
const j = (await sudo<{ run_scheduled_jobs: { expired_bookings: number } }>(`select public.run_scheduled_jobs()`))[0].run_scheduled_jobs;
ok(j.expired_bookings >= 1, "stale pending booking expires via scheduled job");
ok((await sudo<Row>(`select status from public.bookings where id=$1`, [b2]))[0].status === "expired", "booking is EXPIRED");
ok(await fails(cust1, `select public.run_scheduled_jobs()`), "clients cannot run scheduled jobs");

console.log("\nNotifications");
ok((await as(cust1, `select id from public.notifications`)).length >= 3, "customer received notifications");
await as(cust1, `select public.mark_notifications_read()`);
ok((await as(cust1, `select id from public.notifications where read_at is null`)).length === 0, "mark-all-read works");
ok(await fails(cust1, `update public.notifications set title='hacked'`), "users cannot edit notification content");

console.log("\nCustomer views & extensions");
ok((await as(cust1, `select id, brand, model from public.customer_bookings`)).length === 2, "customer_bookings exposes bike details for own bookings");
ok((await as(cust2, `select id from public.customer_bookings where id='${b1}'`)).length === 0, "customer_bookings never exposes another customer's booking");
ok((await as(cust1, `select id, brand from public.customer_complaints`)).length === 1, "customer_complaints exposes own complaints with bike brand");
const extId = (await as<{ id: string }>(cust1, `select public.request_booking_extension('${bikeCoBooking}', current_date + 35, 'Staying longer') as id`))[0].id;
ok(!!extId, "customer can request an extension on a confirmed booking");
ok(await fails(cust1, `select public.review_booking_extension('${extId}', true)`), "customer cannot approve their own extension");
await as(admin, `select public.review_booking_extension('${extId}', true, 'Enjoy!')`);
const extBk = (await sudo<Row>(`select rental_days, end_date from public.bookings where id=$1`, [bikeCoBooking]))[0];
ok(Number(extBk.rental_days) === 5, "approved extension updates booking rental_days & pricing atomically");

console.log("\nOffline bookings (Admin & Owner)");
ok(await fails(cust1, `select public.create_offline_booking('${bikeCo}', current_date+60, current_date+63, 'Walkin', '+628111')`), "customer cannot create offline bookings");
ok(await fails(ownerB, `select public.create_offline_booking('${bikeA}', current_date+60, current_date+63, 'Hijack')`), "owner B cannot create offline booking on owner A's bike");
ok(await fails(ownerA, `select public.create_offline_booking('${bikeCo}', current_date+60, current_date+63, 'Hijack')`), "owner A cannot create offline booking on company bike");

// Admin records an offline walk-in booking paid in cash
const offAdmin = (await as<{ id: string }>(admin, `select public.create_offline_booking('${bikeCo}', current_date+60, current_date+63, 'Walk-in Rider', '+62812345', null, 'Canggu', 'Canggu', 400000, 500000, true, 'cash', 'CASH-01', false, 'WhatsApp deal') as id`))[0].id;
const offAdminRow = (await sudo<Row>(`select status, payment_status, source, total_price, offline_customer_name from public.bookings where id=$1`, [offAdmin]))[0];
ok(offAdminRow.status === "confirmed" && offAdminRow.payment_status === "paid" && offAdminRow.source === "offline_admin" && Number(offAdminRow.total_price) === 900000, "admin offline booking is CONFIRMED + PAID with custom total");
ok((await sudo(`select id from public.payments where booking_id=$1 and status='paid' and provider='offline'`, [offAdmin])).length === 1, "admin paid-offline booking records verified payment in company ledger");
ok(await fails(cust1, `select public.create_booking_request('${bikeCo}', current_date+61, current_date+64, 'a', 'a')`), "online customer cannot double-book dates blocked by admin offline booking");

// Owner A records an offline booking on their own bike
const payCountBefore = (await sudo(`select id from public.payments`)).length;
const payoutCountBefore = (await sudo(`select id from public.owner_payouts where owner_id=$1`, [ownerA])).length;
const offOwner = (await as<{ id: string }>(ownerA, `select public.create_offline_booking('${bikeA}', current_date+70, current_date+74, 'Direct Friend', '+628999', null, 'Ubud', 'Ubud', 600000, 0, true, 'cash', null, false, 'Booked directly') as id`))[0].id;
const offOwnerRow = (await sudo<Row>(`select status, payment_status, source from public.bookings where id=$1`, [offOwner]))[0];
ok(offOwnerRow.status === "confirmed" && offOwnerRow.source === "offline_owner", "owner can record offline booking on their own motorcycle");
ok((await sudo(`select id from public.payments`)).length === payCountBefore, "owner offline booking does not pollute Draiive company payments ledger");
ok(await fails(cust1, `select public.create_booking_request('${bikeA}', current_date+71, current_date+73, 'a', 'a')`), "online customer cannot double-book dates blocked by owner offline booking");
ok(await fails(admin, `select public.create_offline_booking('${bikeA}', current_date+72, current_date+75, 'Double')`), "admin also cannot double-book dates blocked by owner offline booking");
ok((await as(ownerA, `select * from public.owner_rentals where id='${offOwner}'`)).length === 1, "owner sees their offline booking in owner_rentals");
await as(ownerA, `select public.owner_update_offline_booking('${offOwner}', 'active')`);
await as(ownerA, `select public.owner_update_offline_booking('${offOwner}', 'completed')`);
ok((await sudo(`select id from public.owner_payouts where owner_id=$1`, [ownerA])).length === payoutCountBefore, "completed owner offline booking does not create a Draiive payout debt");
ok(await fails(ownerA, `select public.owner_update_offline_booking('${b1}', 'cancelled')`), "owner cannot cancel/update a Draiive-brokered booking via owner RPC");

// Owner cancels an upcoming offline booking -> dates become free again
const offOwner2 = (await as<{ id: string }>(ownerA, `select public.create_offline_booking('${bikeA}', current_date+80, current_date+83, 'Temp Hold') as id`))[0].id;
await as(ownerA, `select public.owner_update_offline_booking('${offOwner2}', 'cancelled', 'Friend cancelled')`);
ok((await as<{ ok: boolean }>(null, `select public.is_motorcycle_available('${bikeA}', current_date+80, current_date+83) as ok`))[0].ok === true, "cancelling owner offline booking immediately frees the dates");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
