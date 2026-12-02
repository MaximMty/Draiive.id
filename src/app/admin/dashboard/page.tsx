import type { Metadata } from "next";
import Link from "next/link";
import { Bike, CalendarClock, CircleDollarSign, Wrench, MessageSquareWarning, Banknote, KeyRound, CheckCircle2, ArrowRight } from "lucide-react";
import { PageHeader, StatCard, Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin dashboard" };

export default async function AdminDashboard() {
  const supabase = await createClient();
  const monthStart = new Date();
  monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);

  const count = async (table: string, f: (q: any) => any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const { count: c } = await f(supabase.from(table).select("id", { count: "exact", head: true }));
    return c ?? 0;
  };

  const [total, available, maintenance, active, pending, complaints, pendingPayments, { data: payments }, { data: recent }] = await Promise.all([
    count("motorcycles", (q) => q.neq("status", "inactive")),
    count("motorcycles", (q) => q.eq("status", "available")),
    count("motorcycles", (q) => q.eq("status", "maintenance")),
    count("bookings", (q) => q.eq("status", "active")),
    count("bookings", (q) => q.eq("status", "pending")),
    count("complaints", (q) => q.in("status", ["open", "in_progress"])),
    count("payments", (q) => q.eq("status", "awaiting_review")),
    supabase.from("payments").select("amount, kind").eq("status", "paid").gte("paid_at", monthStart.toISOString()),
    supabase.from("bookings")
      .select("id, booking_reference, offline_customer_name, status, start_date, end_date, total_price, created_at, motorcycles(brand, model), profiles!bookings_customer_id_fkey(full_name)")
      .order("created_at", { ascending: false }).limit(6),
  ]);

  const revenue = (payments ?? []).reduce((s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)), 0);

  return (
    <>
      <PageHeader title="Dashboard" description="Live overview of Draiive operations." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Motorcycles" value={total} icon={<Bike />} />
        <StatCard label="Available" value={available} icon={<CheckCircle2 />} />
        <StatCard label="Active rentals" value={active} icon={<KeyRound />} />
        <StatCard label="In maintenance" value={maintenance} icon={<Wrench />} tone={maintenance ? "warn" : "default"} />
        <StatCard label="Pending requests" value={pending} icon={<CalendarClock />} tone={pending ? "brand" : "default"} hint={pending ? "Needs review" : undefined} />
        <StatCard label="Open complaints" value={complaints} icon={<MessageSquareWarning />} tone={complaints ? "warn" : "default"} />
        <StatCard label="Payments to review" value={pendingPayments} icon={<Banknote />} tone={pendingPayments ? "warn" : "default"} />
        <StatCard label="Revenue this month" value={<span className="text-xl sm:text-2xl">{formatIDR(revenue)}</span>} icon={<CircleDollarSign />} hint="Net of refunds" />
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Latest booking requests</h2>
          <Link href="/admin/bookings" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">All bookings <ArrowRight className="size-4" /></Link>
        </div>
        {!recent || recent.length === 0 ? (
          <EmptyState title="No bookings yet" description="New requests from customers will appear here." />
        ) : (
          <Card className="divide-y divide-border overflow-hidden">
            {recent.map((b: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
              <Link key={b.id} href={`/admin/bookings/${b.id}`} className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{b.motorcycles?.brand} {b.motorcycles?.model} <span className="font-normal text-muted-foreground">· {b.booking_reference}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{b.profiles?.full_name || b.offline_customer_name || "Walk-in"} · {formatDate(b.start_date)} → {formatDate(b.end_date)}</p>
                </div>
                <StatusBadge status={b.status} />
              </Link>
            ))}
          </Card>
        )}
      </section>
    </>
  );
}
