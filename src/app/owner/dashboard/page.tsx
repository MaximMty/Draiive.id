import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bike, CheckCircle2, CircleDollarSign, KeyRound, MessageSquareWarning, TrendingUp, Wrench, CalendarClock } from "lucide-react";
import { OfflineBookingDialog } from "@/components/booking/offline-booking-dialog";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, formatIDR, todayBali } from "@/lib/utils";

export const metadata: Metadata = { title: "Owner dashboard" };

export default async function OwnerDashboardPage() {
  const profile = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  const [{ data: bikes }, { data: rentals }, { data: services }, { data: complaints }, { data: payouts }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, plate_number, status, mileage, is_active, daily_price, weekly_price, monthly_price, deposit_amount").eq("owner_id", profile.id),
    supabase.from("owner_rentals").select("*").order("start_date", { ascending: false }),
    supabase.from("service_records").select("id, motorcycle_id, service_date, next_service_date, next_service_mileage").order("service_date", { ascending: false }),
    supabase.from("complaints").select("id, status").in("status", ["open", "in_progress"]),
    supabase.from("owner_payouts").select("*").eq("owner_id", profile.id),
  ]);

  const fleet = bikes ?? [];
  const total = fleet.length;
  const available = fleet.filter((b) => b.status === "available").length;
  const rented = fleet.filter((b) => b.status === "rented").length;
  const maintenance = fleet.filter((b) => b.status === "maintenance").length;

  // Upcoming service reminders: latest service record per bike due within 14 days or 300 km
  const soon = todayBali(14);
  const latestByBike = new Map<string, { next_service_date: string | null; next_service_mileage: number | null }>();
  for (const s of services ?? []) {
    if (!latestByBike.has(s.motorcycle_id)) latestByBike.set(s.motorcycle_id, s);
  }
  const upcomingReminders = fleet.filter((b) => {
    const rec = latestByBike.get(b.id);
    if (!rec) return false;
    return (rec.next_service_date && rec.next_service_date <= soon) || (rec.next_service_mileage && b.mileage >= rec.next_service_mileage - 300);
  });

  const grossRevenue = (rentals ?? []).reduce((acc, r) => acc + Number(r.gross_revenue), 0);
  const estEarnings = (rentals ?? []).reduce((acc, r) => acc + Number(r.est_owner_amount), 0);
  const pendingPayouts = (payouts ?? []).filter((p) => p.payout_status === "pending").reduce((s, p) => s + Number(p.owner_amount), 0);

  const activeBikes = fleet.filter((b) => b.is_active).map((b) => ({
    id: b.id,
    label: `${b.brand} ${b.model} · ${b.plate_number}`,
    daily_price: Number(b.daily_price),
    weekly_price: b.weekly_price ? Number(b.weekly_price) : null,
    monthly_price: b.monthly_price ? Number(b.monthly_price) : null,
    deposit_amount: Number(b.deposit_amount),
  }));

  return (
    <>
      <PageHeader
        title="Fleet overview"
        description="Real-time transparency into your motorcycles managed by DRAIIVE.ID."
        actions={<OfflineBookingDialog mode="owner" bikes={activeBikes} />}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total motorcycles" value={total} icon={<Bike />} />
        <StatCard label="Available" value={available} icon={<CheckCircle2 />} />
        <StatCard label="Currently rented" value={rented} icon={<KeyRound />} tone={rented ? "brand" : "default"} />
        <StatCard label="In maintenance" value={maintenance} icon={<Wrench />} tone={maintenance ? "warn" : "default"} />
        <StatCard label="Service reminders" value={upcomingReminders.length} icon={<CalendarClock />} tone={upcomingReminders.length ? "warn" : "default"} hint="Due within 14 days or 300 km" />
        <StatCard label="Active complaints" value={(complaints ?? []).length} icon={<MessageSquareWarning />} tone={(complaints ?? []).length ? "warn" : "default"} />
        <StatCard label="Total rental revenue" value={<span className="text-xl sm:text-2xl">{formatIDR(grossRevenue)}</span>} icon={<TrendingUp />} />
        <StatCard
          label="Est. owner earnings"
          value={<span className="text-xl sm:text-2xl">{formatIDR(estEarnings)}</span>}
          icon={<CircleDollarSign />}
          tone="brand"
          hint={pendingPayouts > 0 ? `${formatIDR(pendingPayouts)} pending payout` : "After Draiive commission"}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">My motorcycles</h2>
            <Link href="/owner/fleet" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
              View all <ArrowRight className="size-4" />
            </Link>
          </div>
          {!fleet.length ? (
            <EmptyState title="No motorcycles linked yet" description="Draiive administrators register and link motorcycles to your owner account." />
          ) : (
            <Card className="divide-y divide-border overflow-hidden">
              {fleet.map((b) => (
                <Link key={b.id} href={`/owner/fleet/${b.id}`} className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/50">
                  <div>
                    <p className="text-sm font-semibold">{b.brand} {b.model}</p>
                    <p className="text-xs text-muted-foreground">{b.plate_number} · {b.mileage.toLocaleString("id-ID")} km</p>
                  </div>
                  <StatusBadge status={b.status} />
                </Link>
              ))}
            </Card>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent rentals</h2>
            <Link href="/owner/earnings" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
              Earnings <ArrowRight className="size-4" />
            </Link>
          </div>
          {!rentals?.length ? (
            <EmptyState title="No rentals yet" description="Confirmed, active and completed rentals for your fleet appear here." />
          ) : (
            <Card className="divide-y divide-border overflow-hidden">
              {rentals.slice(0, 6).map((r) => (
                <Link key={r.id} href={`/owner/fleet/${r.motorcycle_id}?tab=rentals`} className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/50">
                  <div>
                    <p className="text-sm font-semibold">{r.booking_reference} · {r.customer_first_name}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(r.start_date)} → {formatDate(r.end_date)} ({r.rental_days}d)</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">{formatIDR(r.est_owner_amount)}</p>
                    <StatusBadge status={r.status} />
                  </div>
                </Link>
              ))}
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
