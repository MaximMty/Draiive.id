import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BookingActions } from "@/components/booking/booking-actions";
import { ExtensionReviewButtons } from "@/components/booking/extension-review";
import { StatusBadge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, formatDateTime, formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff · Booking" };

export default async function StaffBookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const profile = await requireRole(["staff", "admin"], { permission: "bookings" });
  const canPay = profile.role === "admin" || profile.staff_permissions.includes("payments");

  const supabase = await createClient();
  const [{ data: b }, { data: history }, { data: extensions }] = await Promise.all([
    supabase.from("bookings")
      .select("*, motorcycles(brand, model, plate_number), profiles!bookings_customer_id_fkey(full_name, email, phone)")
      .eq("id", id).maybeSingle(),
    supabase.from("booking_status_history").select("*").eq("booking_id", id).order("created_at", { ascending: true }),
    supabase.from("booking_extension_requests").select("*").eq("booking_id", id).eq("status", "pending"),
  ]);
  if (!b) notFound();
  const bk = b as any; // eslint-disable-line @typescript-eslint/no-explicit-any

  return (
    <>
      <Link href="/staff/bookings" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Bookings
      </Link>
      <PageHeader
        title={bk.booking_reference}
        description={`${bk.motorcycles?.brand} ${bk.motorcycles?.model} · ${bk.motorcycles?.plate_number}`}
        actions={<><StatusBadge status={bk.status} /><StatusBadge status={bk.payment_status} /></>}
      />

      <Card className="mb-6 p-4 sm:p-5">
        <BookingActions bookingId={bk.id} status={bk.status} canPay={canPay} />
      </Card>

      {extensions && extensions.length > 0 && (
        <Card className="mb-6 space-y-3 p-5">
          <h2 className="font-semibold">Pending extension requests</h2>
          {extensions.map((ex) => (
            <div key={ex.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>Extend to {formatDate(ex.requested_end_date)} (+{ex.additional_days}d)</span>
              <ExtensionReviewButtons requestId={ex.id} />
            </div>
          ))}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Rental details</h2>
          <dl className="space-y-2 text-sm">
            {[
              ["Customer", `${bk.profiles?.full_name || bk.offline_customer_name || "Walk-in"} (${bk.profiles?.phone ?? bk.offline_customer_phone ?? bk.profiles?.email ?? "offline"})`],
              ["Pickup", `${formatDate(bk.start_date)} · ${bk.pickup_location}`],
              ["Return", `${formatDate(bk.end_date)} · ${bk.return_location}`],
              ["Total price", formatIDR(bk.total_price)],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold">History</h2>
          <ol className="relative space-y-3 border-l border-border pl-5">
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
