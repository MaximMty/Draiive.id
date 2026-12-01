import type { Metadata } from "next";
import { BarChart3, Bike, CircleDollarSign, Percent, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports & audit" };

export default async function AdminReportsPage() {
  const supabase = await createClient();
  const [{ data: bikes }, { data: bookings }, { data: payments }, { data: payouts }, { data: services }, { data: audit }] =
    await Promise.all([
      supabase.from("motorcycles").select("id, ownership_type, status, brand, model"),
      supabase.from("bookings").select("id, motorcycle_id, status, subtotal, rental_days"),
      supabase.from("payments").select("amount, kind, status").eq("status", "paid"),
      supabase.from("owner_payouts").select("gross_revenue, commission_amount, owner_amount, payout_status"),
      supabase.from("service_records").select("cost"),
      supabase.from("audit_log").select("id, action, entity_type, entity_id, created_at").order("created_at", { ascending: false }).limit(25),
    ]);

  const netCollected = (payments ?? []).reduce((s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)), 0);
  const maintenanceCost = (services ?? []).reduce((s, r) => s + Number(r.cost), 0);
  const ownerPayoutTotal = (payouts ?? []).reduce((s, p) => s + Number(p.owner_amount), 0);
  const draiiveCommission = (payouts ?? []).reduce((s, p) => s + Number(p.commission_amount), 0);

  const companyBikes = (bikes ?? []).filter((b) => b.ownership_type === "company").length;
  const externalBikes = (bikes ?? []).filter((b) => b.ownership_type === "external").length;
  const completedBookings = (bookings ?? []).filter((b) => b.status === "completed").length;
  const activeBookings = (bookings ?? []).filter((b) => b.status === "active").length;

  return (
    <>
      <PageHeader title="Company reports & audit trail" description="Financial totals, hybrid fleet mix and immutable operational audit log." />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Net collected" value={<span className="text-xl">{formatIDR(netCollected)}</span>} icon={<CircleDollarSign />} tone="brand" hint="Paid minus refunds" />
        <StatCard label="Draiive commissions" value={<span className="text-xl">{formatIDR(draiiveCommission)}</span>} icon={<Percent />} hint={`Owner payouts: ${formatIDR(ownerPayoutTotal)}`} />
        <StatCard label="Maintenance spend" value={<span className="text-xl">{formatIDR(maintenanceCost)}</span>} icon={<Wrench />} />
        <StatCard label="Fleet mix" value={`${companyBikes} / ${externalBikes}`} icon={<Bike />} hint="Company / External bikes" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><BarChart3 className="size-4" /> Operational summary</h2>
          <dl className="divide-y divide-border text-sm">
            {[
              ["Total bookings (all time)", String((bookings ?? []).length)],
              ["Active rentals now", String(activeBookings)],
              ["Completed rentals", String(completedBookings)],
              ["Company-owned motorcycles", String(companyBikes)],
              ["Externally owned motorcycles", String(externalBikes)],
              ["Pending owner payouts", formatIDR((payouts ?? []).filter((p) => p.payout_status === "pending").reduce((s, p) => s + Number(p.owner_amount), 0))],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
            ))}
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Recent audit trail</h2>
          {!audit?.length ? (
            <p className="text-sm text-muted-foreground">No audited events yet.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto text-xs">
              {audit.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <span className="font-semibold">{a.entity_type}</span>
                    {a.entity_id && <span className="ml-1.5 font-mono text-muted-foreground">{a.entity_id.slice(0, 8)}</span>}
                    <p className="text-muted-foreground">{formatDateTime(a.created_at)}</p>
                  </div>
                  <Badge tone={a.action === "INSERT" ? "green" : "blue"}>{a.action}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
