import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, ExternalLink } from "lucide-react";
import { PaymentReviewButtons, RefundButton } from "@/components/operations/payment-controls";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/server";
import { isMidtransConfigured } from "@/lib/payments/midtrans";
import { formatDateTime, formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments" };

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string; method?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();

  let q = supabase
    .from("payments")
    .select("*, bookings(id, booking_reference, profiles!bookings_customer_id_fkey(full_name, email))")
    .order("created_at", { ascending: false })
    .limit(150);
  if (sp.status) q = q.eq("status", sp.status);
  if (sp.method) q = q.eq("method", sp.method);

  const [{ data: payments }, { data: paidBookings }, { data: proofs }] = await Promise.all([
    q,
    supabase.from("bookings").select("id, booking_reference").in("payment_status", ["partial", "paid"]).order("created_at", { ascending: false }).limit(80),
    supabase.from("attachments").select("id, related_id").eq("related_type", "payment"),
  ]);

  const proofByPayment = new Map<string, string>();
  for (const a of proofs ?? []) proofByPayment.set(a.related_id, a.id);

  return (
    <>
      <PageHeader
        title="Payments"
        description="Verify manual transfer proofs, review cash/online payments and issue audited refunds."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={isMidtransConfigured() ? "green" : "amber"}>
              Midtrans: {isMidtransConfigured() ? "Configured" : "Manual mode (keys not set)"}
            </Badge>
            <RefundButton bookings={(paidBookings ?? []).map((b) => ({ id: b.id, label: b.booking_reference }))} />
          </div>
        }
      />

      <form className="mb-5 flex flex-wrap gap-3">
        <Select name="status" defaultValue={sp.status ?? ""} className="w-44" aria-label="Status">
          <option value="">All statuses</option>
          {["awaiting_review", "paid", "pending", "rejected", "failed", "cancelled"].map((s) => (
            <option key={s} value={s}>{titleCase(s)}</option>
          ))}
        </Select>
        <Select name="method" defaultValue={sp.method ?? ""} className="w-44" aria-label="Method">
          <option value="">All methods</option>
          <option value="cash">Cash</option>
          <option value="bank_transfer">Bank transfer</option>
          <option value="online">Online (Midtrans)</option>
        </Select>
        <Button type="submit" variant="dark">Filter</Button>
      </form>

      {!payments?.length ? (
        <EmptyState icon={<CreditCard className="size-5" />} title="No payments found" description="Record manual payments from any booking page, or wait for customer transfer proofs." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference / Proof</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((p: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
                const proofId = proofByPayment.get(p.id);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/admin/bookings/${p.booking_id}`} className="hover:underline">
                        {p.bookings?.booking_reference ?? p.booking_id.slice(0, 8)}
                      </Link>
                      <p className="text-xs font-normal text-muted-foreground">{formatDateTime(p.paid_at ?? p.created_at)}</p>
                    </td>
                    <td className="px-4 py-3">{p.bookings?.profiles?.full_name || p.bookings?.profiles?.email || "—"}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      <span className={p.kind === "refund" ? "text-red-600" : ""}>
                        {p.kind === "refund" ? "−" : ""}{formatIDR(p.amount)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{titleCase(p.method)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {p.transaction_reference && <p className="font-mono text-foreground">{p.transaction_reference}</p>}
                      {proofId && (
                        <a href={`/api/files/${proofId}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
                          View proof <ExternalLink className="size-3" />
                        </a>
                      )}
                      {!p.transaction_reference && !proofId && "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status === "paid" ? "paid" : p.status === "awaiting_review" ? "pending" : "cancelled"} />
                    </td>
                    <td className="px-4 py-3">
                      {p.status === "awaiting_review" ? <PaymentReviewButtons paymentId={p.id} /> : <span className="text-xs text-muted-foreground">{p.notes ?? "—"}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
