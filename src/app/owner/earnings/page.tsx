import type { Metadata } from "next";
import { CircleDollarSign, Clock, CheckCircle2, Percent, TrendingUp } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Earnings" };

export default async function OwnerEarningsPage() {
  const profile = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  const [{ data: rentals }, { data: payouts }, { data: agreements }] = await Promise.all([
    supabase.from("owner_rentals").select("*").order("start_date", { ascending: false }),
    supabase.from("owner_payouts").select("*").eq("owner_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("owner_agreements").select("*").eq("owner_id", profile.id).eq("status", "active").order("agreement_start", { ascending: false }).limit(1),
  ]);

  const gross = (rentals ?? []).reduce((s, r) => s + Number(r.gross_revenue), 0);
  const commission = (rentals ?? []).reduce((s, r) => s + Number(r.est_commission), 0);
  const ownerShare = (rentals ?? []).reduce((s, r) => s + Number(r.est_owner_amount), 0);
  const pendingPayout = (payouts ?? []).filter((p) => p.payout_status === "pending").reduce((s, p) => s + Number(p.owner_amount), 0);
  const paidPayout = (payouts ?? []).filter((p) => p.payout_status === "paid").reduce((s, p) => s + Number(p.owner_amount), 0);
  const activeAgreement = agreements?.[0];

  return (
    <>
      <PageHeader
        title="Earnings & payouts"
        description={
          activeAgreement
            ? `Active agreement: ${activeAgreement.commission_type === "percentage" ? `${activeAgreement.commission_value}% Draiive commission` : `${formatIDR(activeAgreement.commission_value)} fixed per booking`} (since ${formatDate(activeAgreement.agreement_start)}).`
            : "Standard Draiive commission rate applies unless a custom agreement is active."
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Gross revenue" value={<span className="text-xl">{formatIDR(gross)}</span>} icon={<TrendingUp />} />
        <StatCard label="Draiive commission" value={<span className="text-xl">{formatIDR(commission)}</span>} icon={<Percent />} />
        <StatCard label="Owner share" value={<span className="text-xl">{formatIDR(ownerShare)}</span>} icon={<CircleDollarSign />} tone="brand" />
        <StatCard label="Pending payouts" value={<span className="text-xl">{formatIDR(pendingPayout)}</span>} icon={<Clock />} tone={pendingPayout ? "warn" : "default"} />
        <StatCard label="Completed payouts" value={<span className="text-xl">{formatIDR(paidPayout)}</span>} icon={<CheckCircle2 />} />
      </div>

      <div className="mt-8 space-y-6">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Rental transactions</h2>
          {!rentals?.length ? (
            <EmptyState title="No rental transactions yet" description="Confirmed, active and completed rentals on your fleet will appear here." />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Gross</th>
                    <th className="px-4 py-3">Commission</th>
                    <th className="px-4 py-3">Your share</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rentals.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-medium">{r.booking_reference}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(r.start_date)} → {formatDate(r.end_date)}</td>
                      <td className="px-4 py-3 tabular-nums">{formatIDR(r.gross_revenue)}</td>
                      <td className="px-4 py-3 tabular-nums text-muted-foreground">−{formatIDR(r.est_commission)}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{formatIDR(r.est_owner_amount)}</td>
                      <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Payout statements</h2>
          {!payouts?.length ? (
            <EmptyState title="No payouts recorded yet" description="A payout statement is generated automatically when a rental is completed." />
          ) : (
            <Card className="divide-y divide-border">
              {payouts.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm">
                  <div>
                    <p className="font-semibold tabular-nums">{formatIDR(p.owner_amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      Gross {formatIDR(p.gross_revenue)} · Commission {formatIDR(p.commission_amount)}
                      {p.paid_at ? ` · Paid ${formatDate(p.paid_at)}` : ""}
                      {p.notes ? ` · ${p.notes}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={p.payout_status === "paid" ? "paid" : p.payout_status === "pending" ? "pending" : "cancelled"} />
                </div>
              ))}
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
