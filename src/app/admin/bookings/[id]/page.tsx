import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText } from "lucide-react";
import { AdminNotesForm, BookingActions } from "@/components/booking/booking-actions";
import { ExtensionReviewButtons } from "@/components/booking/extension-review";
import { PaymentReviewButtons } from "@/components/operations/payment-controls";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, formatDateTime, formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Booking" };

export default async function AdminBookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const profile = await requireRole(["admin"]);
  const supabase = await createClient();

  const [{ data: b }, { data: history }, { data: payments }, { data: docs }, { data: extensions }] = await Promise.all([
    supabase.from("bookings")
      .select("*, motorcycles(id, brand, model, plate_number, ownership_type), profiles!bookings_customer_id_fkey(full_name, email, phone)")
      .eq("id", id).maybeSingle(),
    supabase.from("booking_status_history").select("*").eq("booking_id", id).order("created_at", { ascending: true }),
    supabase.from("payments").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
    supabase.from("attachments").select("id, label, created_at").eq("related_type", "booking").eq("related_id", id).order("created_at", { ascending: false }),
    supabase.from("booking_extension_requests").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
  ]);
  if (!b) notFound();
  const bk = b as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const paid = (payments ?? []).filter((p) => p.status === "paid").reduce((s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)), 0);

  return (
    <>
      <Link href="/admin/bookings" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Bookings</Link>
      <PageHeader title={bk.booking_reference} description={`${bk.motorcycles?.brand} ${bk.motorcycles?.model} · ${bk.motorcycles?.plate_number}`}
        actions={<>
          {bk.source && bk.source !== "online" && (
            <Badge tone={bk.source === "offline_owner" ? "violet" : "brand"}>
              {bk.source === "offline_owner" ? "Owner offline" : "Offline booking"}
            </Badge>
          )}
          <StatusBadge status={bk.status} />
          <StatusBadge status={bk.payment_status} />
        </>} />

      <Card className="mb-6 p-4 sm:p-5"><BookingActions bookingId={bk.id} status={bk.status} canPay={profile.role === "admin"} /></Card>
      {bk.expires_at && ["pending", "approved"].includes(bk.status) && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {bk.status === "pending" ? "Review before" : "Payment due before"} <strong>{formatDateTime(bk.expires_at)}</strong> — after that the reservation expires automatically.
        </p>
      )}

      {extensions && extensions.length > 0 && (
        <Card className="mb-6 space-y-3 border-brand-500/30 bg-brand-50/40 p-5">
          <h2 className="font-semibold">Extension requests</h2>
          <ul className="divide-y divide-border text-sm">
            {extensions.map((ex) => (
              <li key={ex.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-medium">Extend to {formatDate(ex.requested_end_date)} (+{ex.additional_days} days · est. {formatIDR(ex.estimated_extra)})</p>
                  {ex.customer_notes && <p className="text-xs text-muted-foreground">{ex.customer_notes}</p>}
                </div>
                {ex.status === "pending" ? <ExtensionReviewButtons requestId={ex.id} /> : <StatusBadge status={ex.status} />}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Rental</h2>
          <dl className="space-y-2.5 text-sm">
            {[
              ["Pickup", `${formatDate(bk.start_date)} · ${bk.pickup_location}`],
              ["Return", `${formatDate(bk.end_date)} · ${bk.return_location}`],
              ["Duration", `${bk.rental_days} day${bk.rental_days === 1 ? "" : "s"}`],
              ["Rental price", formatIDR(bk.subtotal)],
              ["Deposit", formatIDR(bk.deposit_amount)],
              ["Total", formatIDR(bk.total_price)],
              ["Paid (net)", formatIDR(paid)],
              ["Outstanding", formatIDR(Math.max(0, Number(bk.total_price) - paid))],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
          {bk.customer_notes && <p className="mt-4 rounded-xl bg-surface p-3 text-sm"><span className="font-medium">Customer note:</span> {bk.customer_notes}</p>}
          {bk.cancellation_reason && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"><span className="font-medium">Reason:</span> {bk.cancellation_reason}</p>}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Customer</h2>
            <p className="text-sm font-medium">{bk.profiles?.full_name || bk.offline_customer_name || "Walk-in renter"}</p>
            <p className="text-sm text-muted-foreground">{bk.profiles?.email ?? "Offline / no registered account"}</p>
            <p className="text-sm text-muted-foreground">{bk.profiles?.phone ?? bk.offline_customer_phone ?? "No phone"}</p>
            {docs && docs.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Uploaded documents</p>
                <ul className="space-y-1.5 text-sm">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5"><FileText className="size-3.5 text-muted-foreground" />{titleCase(d.label ?? "document")}</span>
                      <a href={`/api/files/${d.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
                        View <ExternalLink className="size-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Internal notes</h2>
            <AdminNotesForm bookingId={bk.id} initial={bk.admin_notes ?? ""} />
          </Card>
        </div>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Payments</h2>
          {!payments?.length ? <p className="text-sm text-muted-foreground">No payments recorded.</p> : (
            <ul className="divide-y divide-border text-sm">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <span>
                    <span className="font-medium">{p.kind === "refund" ? "−" : ""}{formatIDR(p.amount)}</span><br />
                    <span className="text-xs text-muted-foreground">{titleCase(p.method)} · {formatDateTime(p.paid_at ?? p.created_at)}{p.transaction_reference ? ` · ${p.transaction_reference}` : ""}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {p.status === "awaiting_review" ? <PaymentReviewButtons paymentId={p.id} /> : <StatusBadge status={p.status === "paid" ? "paid" : "cancelled"} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold">History</h2>
          <ol className="relative space-y-4 border-l border-border pl-5">
            {(history ?? []).map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-brand-500 ring-4 ring-white" />
                <p className="text-sm font-medium">{titleCase(h.new_status)}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}{h.notes ? ` · ${h.notes}` : ""}</p>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}
