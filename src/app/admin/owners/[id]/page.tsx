import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { AgreementForm, EndAgreementButton, MarkPayoutPaidButton } from "@/components/operations/owner-controls";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Owner details" };

export default async function AdminOwnerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();

  const [{ data: owner }, { data: bikes }, { data: agreements }, { data: payouts }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("motorcycles").select("id, brand, model, plate_number, status, daily_price").eq("owner_id", id).order("created_at", { ascending: false }),
    supabase.from("owner_agreements").select("*").eq("owner_id", id).order("agreement_start", { ascending: false }),
    supabase.from("owner_payouts").select("*, bookings(booking_reference)").eq("owner_id", id).order("created_at", { ascending: false }),
  ]);
  if (!owner) notFound();

  const totalGross = (payouts ?? []).reduce((s, p) => s + Number(p.gross_revenue), 0);
  const totalCommission = (payouts ?? []).reduce((s, p) => s + Number(p.commission_amount), 0);
  const pendingPayout = (payouts ?? []).filter((p) => p.payout_status === "pending").reduce((s, p) => s + Number(p.owner_amount), 0);
  const paidPayout = (payouts ?? []).filter((p) => p.payout_status === "paid").reduce((s, p) => s + Number(p.owner_amount), 0);

  return (
    <>
      <Link href="/admin/owners" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Owners
      </Link>
      <PageHeader
        title={owner.full_name || owner.email}
        description={`${owner.email}${owner.phone ? ` · ${owner.phone}` : ""}`}
        actions={<Button asChild size="sm"><Link href="/admin/fleet/new"><Plus /> Register motorcycle</Link></Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Motorcycles" value={(bikes ?? []).length} />
        <StatCard label="Gross revenue" value={<span className="text-xl">{formatIDR(totalGross)}</span>} />
        <StatCard label="Draiive commission" value={<span className="text-xl">{formatIDR(totalCommission)}</span>} />
        <StatCard label="Pending payout" value={<span className="text-xl">{formatIDR(pendingPayout)}</span>} tone={pendingPayout ? "warn" : "default"} hint={`${formatIDR(paidPayout)} paid`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Commission agreements</h2>
          <AgreementForm ownerId={owner.id} />
          {agreements && agreements.length > 0 && (
            <ul className="divide-y divide-border border-t border-border pt-3 text-sm">
              {agreements.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-semibold">
                      {a.commission_type === "percentage" ? `${a.commission_value}%` : `${formatIDR(a.commission_value)} / booking`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(a.agreement_start)} → {a.agreement_end ? formatDate(a.agreement_end) : "Ongoing"}
                      {a.notes ? ` · ${a.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={a.status === "active" ? "green" : "grey"}>{a.status}</Badge>
                    {a.status === "active" && <EndAgreementButton agreementId={a.id} ownerId={owner.id} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Owner&apos;s motorcycles</h2>
          {!bikes?.length ? (
            <p className="text-sm text-muted-foreground">No motorcycles assigned to this owner yet.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {bikes.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 py-3">
                  <Link href={`/admin/fleet/${b.id}`} className="hover:underline">
                    <p className="font-semibold">{b.brand} {b.model}</p>
                    <p className="text-xs text-muted-foreground">{b.plate_number} · {formatIDR(b.daily_price)}/day</p>
                  </Link>
                  <StatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <h2 className="mb-3 font-semibold">Owner payouts</h2>
        {!payouts?.length ? (
          <p className="text-sm text-muted-foreground">Payout rows are created automatically when rentals on this owner&apos;s motorcycles are completed.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {payouts.map((p: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold tabular-nums">
                    {formatIDR(p.owner_amount)} <span className="font-normal text-muted-foreground">· {p.bookings?.booking_reference ?? ""}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Gross {formatIDR(p.gross_revenue)} − Commission {formatIDR(p.commission_amount)}
                    {p.paid_at ? ` · Paid ${formatDate(p.paid_at)}` : ""}
                    {p.notes ? ` · ${p.notes}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={p.payout_status === "paid" ? "paid" : p.payout_status === "pending" ? "pending" : "cancelled"} />
                  {p.payout_status === "pending" && <MarkPayoutPaidButton payoutId={p.id} ownerId={owner.id} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
