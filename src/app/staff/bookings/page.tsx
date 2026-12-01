import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff · Bookings" };

export default async function StaffBookingsPage() {
  await requireRole(["staff", "admin"], { permission: "bookings" });
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select("id, booking_reference, status, payment_status, start_date, end_date, total_price, motorcycles(brand, model), profiles!bookings_customer_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <PageHeader title="Booking operations" description="Review pending requests, manage handovers and mark returns completed." />
      {!data?.length ? (
        <EmptyState title="No bookings yet" description="Customer booking requests appear here." />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {data.map((b: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
            <Link key={b.id} href={`/staff/bookings/${b.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/40">
              <div>
                <p className="font-semibold">{b.booking_reference} · {b.motorcycles?.brand} {b.motorcycles?.model}</p>
                <p className="text-xs text-muted-foreground">{b.profiles?.full_name || "Customer"} · {formatDate(b.start_date)} → {formatDate(b.end_date)} · {formatIDR(b.total_price)}</p>
              </div>
              <div className="flex gap-1.5">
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
