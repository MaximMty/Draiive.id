import type { Metadata } from "next";
import Link from "next/link";
import { OfflineBookingDialog } from "@/components/booking/offline-booking-dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff · Bookings" };

export default async function StaffBookingsPage() {
  await requireRole(["staff", "admin"], { permission: "bookings" });
  const supabase = await createClient();
  const [{ data }, { data: bikes }, { data: customers }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_reference, source, offline_customer_name, status, payment_status, start_date, end_date, total_price, motorcycles(brand, model), profiles!bookings_customer_id_fkey(full_name)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("motorcycles").select("id, brand, model, plate_number, daily_price, weekly_price, monthly_price, deposit_amount").eq("is_active", true).order("brand"),
    supabase.from("profiles").select("id, full_name, email").eq("role", "customer").eq("is_active", true).order("full_name").limit(200),
  ]);

  const bikeOpts = (bikes ?? []).map((m) => ({
    id: m.id,
    label: `${m.brand} ${m.model} · ${m.plate_number}`,
    daily_price: Number(m.daily_price),
    weekly_price: m.weekly_price ? Number(m.weekly_price) : null,
    monthly_price: m.monthly_price ? Number(m.monthly_price) : null,
    deposit_amount: Number(m.deposit_amount),
  }));
  const custOpts = (customers ?? []).map((c) => ({
    id: c.id,
    label: `${c.full_name || c.email} (${c.email})`,
  }));

  return (
    <>
      <PageHeader
        title="Booking operations"
        description="Review online requests, log offline/walk-in bookings and manage handovers."
        actions={<OfflineBookingDialog mode="admin" bikes={bikeOpts} customers={custOpts} />}
      />
      {!data?.length ? (
        <EmptyState title="No bookings yet" description="Customer booking requests and offline rentals appear here." />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {data.map((b: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
            <Link key={b.id} href={`/staff/bookings/${b.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/40">
              <div>
                <p className="font-semibold">{b.booking_reference} · {b.motorcycles?.brand} {b.motorcycles?.model}</p>
                <p className="text-xs text-muted-foreground">
                  {b.profiles?.full_name || b.offline_customer_name || "Walk-in"} · {formatDate(b.start_date)} → {formatDate(b.end_date)} · {formatIDR(b.total_price)}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {b.source && b.source !== "online" && (
                  <Badge tone={b.source === "offline_owner" ? "violet" : "brand"}>
                    {b.source === "offline_owner" ? "Owner offline" : "Offline"}
                  </Badge>
                )}
                <StatusBadge status={b.status} />
                <StatusBadge status={b.payment_status} />
              </div>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
