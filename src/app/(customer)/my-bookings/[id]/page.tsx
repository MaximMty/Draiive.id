import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, ExternalLink, Clock } from "lucide-react";
import { BikeImage } from "@/components/brand/bike-image";
import { StatusBadge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import {
  CancelBookingButton,
  DocumentUploadForm,
  ExtensionRequestForm,
  PaymentSubmitPanel,
} from "@/components/customer/booking-detail-controls";
import { createClient } from "@/lib/supabase/server";
import { isMidtransConfigured } from "@/lib/payments/midtrans";
import { formatDate, formatDateTime, formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Booking details" };

export default async function CustomerBookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();

  const [{ data: bk }, { data: history }, { data: payments }, { data: docs }, { data: extensions }] = await Promise.all([
    supabase.from("customer_bookings").select("*").eq("id", id).maybeSingle(),
    supabase.from("booking_status_history").select("*").eq("booking_id", id).order("created_at", { ascending: true }),
    supabase.from("payments").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
    supabase.from("attachments").select("*").eq("related_type", "booking").eq("related_id", id).order("created_at", { ascending: false }),
    supabase.from("booking_extension_requests").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
  ]);

  if (!bk) notFound();

  const paidNet = (payments ?? [])
    .filter((p) => p.status === "paid")
    .reduce((acc, p) => acc + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)), 0);
  const outstanding = Math.max(0, Number(bk.total_price) - paidNet);

  return (
    <>
      <Link href="/my-bookings" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> My bookings
      </Link>

      <PageHeader
        title={`${bk.brand} ${bk.model}`}
        description={`${bk.booking_reference}${bk.plate_number ? ` · Plate ${bk.plate_number}` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={bk.status} />
            <StatusBadge status={bk.payment_status} />
            {["pending", "approved"].includes(bk.status) && <CancelBookingButton bookingId={bk.id} />}
          </div>
        }
      />

      {bk.expires_at && ["pending", "approved"].includes(bk.status) && (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Clock className="mt-0.5 size-4 shrink-0" />
          <p>
            {bk.status === "pending"
              ? `Your booking request is awaiting admin review (expires ${formatDateTime(bk.expires_at)}).`
              : `Approved! Complete payment before ${formatDateTime(bk.expires_at)} to confirm your reservation.`}
          </p>
        </div>
      )}

      {bk.cancellation_reason && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <span className="font-semibold">Reason:</span> {bk.cancellation_reason}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <BikeImage path={bk.primary_image} alt={`${bk.brand} ${bk.model}`} className="aspect-[16/9]" />
            <dl className="divide-y divide-border p-5 text-sm">
              {[
                ["Pickup", `${formatDate(bk.start_date)} · ${bk.pickup_location}`],
                ["Return", `${formatDate(bk.end_date)} · ${bk.return_location}`],
                ["Duration", `${bk.rental_days} day${bk.rental_days === 1 ? "" : "s"}`],
                ["Rental subtotal", formatIDR(bk.subtotal)],
                ["Refundable deposit", formatIDR(bk.deposit_amount)],
                ["Total", formatIDR(bk.total_price)],
                ["Paid so far", formatIDR(paidNet)],
                ["Balance due", formatIDR(outstanding)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          {["approved", "confirmed", "active"].includes(bk.status) && outstanding > 0 && (
            <Card className="p-5">
              <h2 className="mb-4 text-lg font-semibold">Complete payment</h2>
              <PaymentSubmitPanel
                bookingId={bk.id}
                outstanding={outstanding}
                status={bk.status}
                midtransEnabled={isMidtransConfigured()}
              />
            </Card>
          )}

          {["pending", "approved", "confirmed", "active"].includes(bk.status) && (
            <Card className="space-y-4 p-5">
              <div>
                <h2 className="text-lg font-semibold">Booking documents</h2>
                <p className="mt-1 text-sm text-muted-foreground">Upload your passport/ID and motorcycle driving licence securely.</p>
              </div>
              <DocumentUploadForm bookingId={bk.id} />
              {docs && docs.length > 0 && (
                <ul className="divide-y divide-border border-t border-border pt-3 text-sm">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 py-2.5">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <FileText className="size-4 text-muted-foreground" />
                        {titleCase(d.label ?? "document")}
                      </span>
                      <a href={`/api/files/${d.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
                        View <ExternalLink className="size-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {["confirmed", "active"].includes(bk.status) && (
            <Card className="space-y-4 p-5">
              <div>
                <h2 className="text-lg font-semibold">Request rental extension</h2>
                <p className="mt-1 text-sm text-muted-foreground">Need the bike for longer? Send an extension request for approval.</p>
              </div>
              <ExtensionRequestForm bookingId={bk.id} currentEndDate={bk.end_date} />
              {extensions && extensions.length > 0 && (
                <ul className="divide-y divide-border border-t border-border pt-3 text-sm">
                  {extensions.map((ex) => (
                    <li key={ex.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div>
                        <p className="font-medium">Extend to {formatDate(ex.requested_end_date)} (+{ex.additional_days}d)</p>
                        <p className="text-xs text-muted-foreground">Est. extra {formatIDR(ex.estimated_extra)}{ex.admin_notes ? ` · ${ex.admin_notes}` : ""}</p>
                      </div>
                      <StatusBadge status={ex.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Payment history</h2>
            {!payments?.length ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-medium">{p.kind === "refund" ? "−" : ""}{formatIDR(p.amount)}</p>
                      <p className="text-xs text-muted-foreground">{titleCase(p.method)} · {formatDateTime(p.paid_at ?? p.created_at)}</p>
                    </div>
                    <StatusBadge status={p.status === "paid" ? "paid" : p.status === "awaiting_review" ? "pending" : "cancelled"} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Status timeline</h2>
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

          {["confirmed", "active", "completed"].includes(bk.status) && (
            <Card className="bg-surface p-5">
              <p className="text-sm font-semibold">Having an issue with this motorcycle?</p>
              <p className="mt-1 text-xs text-muted-foreground">Report mechanical, safety or service issues directly to our Bali team.</p>
              <Link href="/my-reports" className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:underline">
                Submit a report →
              </Link>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
