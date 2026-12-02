import type { Metadata } from "next";
import Link from "next/link";
import { OfflineBookingDialog } from "@/components/booking/offline-booking-dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, ErrorState, PageHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Bookings" };

const STATUSES = ["pending", "approved", "confirmed", "active", "completed", "rejected", "cancelled", "expired"];

export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<{ status?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase
    .from("bookings")
    .select("id, booking_reference, source, offline_customer_name, status, payment_status, start_date, end_date, total_price, created_at, motorcycles(brand, model, plate_number), profiles!bookings_customer_id_fkey(full_name, email)")
    .order("created_at", { ascending: false }).limit(200);
  if (sp.status && STATUSES.includes(sp.status)) q = q.eq("status", sp.status);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("start_date", sp.from);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("start_date", sp.to);

  const [{ data, error }, { data: bikes }, { data: customers }] = await Promise.all([
    q,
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
        title="Bookings"
        description="Review online requests, record offline/walk-in bookings and manage active rentals."
        actions={<OfflineBookingDialog mode="admin" bikes={bikeOpts} customers={custOpts} />}
      />
      <form className="mb-5 grid gap-3 sm:grid-cols-[200px_1fr_1fr_auto]">
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </Select>
        <input type="date" name="from" defaultValue={sp.from} aria-label="Pickup from" className="h-11 rounded-xl border border-border bg-white px-3.5 text-sm" />
        <input type="date" name="to" defaultValue={sp.to} aria-label="Pickup to" className="h-11 rounded-xl border border-border bg-white px-3.5 text-sm" />
        <Button type="submit" variant="dark">Filter</Button>
      </form>

      {error ? <ErrorState description="Couldn't load bookings." /> : !data?.length ? (
        <EmptyState title="No bookings found" description="Online requests and offline bookings appear here." />
      ) : (
        <>
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Motorcycle</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Payment</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.map((b: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
                  const customerLabel = b.profiles?.full_name || b.offline_customer_name || b.profiles?.email || "Walk-in";
                  return (
                    <tr key={b.id} className="transition-colors hover:bg-muted/40">
                      <td className="px-4 py-3 font-medium">
                        <Link href={`/admin/bookings/${b.id}`} className="hover:underline">{b.booking_reference}</Link>
                        {b.source && b.source !== "online" && (
                          <div className="mt-1">
                            <Badge tone={b.source === "offline_owner" ? "violet" : "brand"}>
                              {b.source === "offline_owner" ? "Owner offline" : "Offline"}
                            </Badge>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">{customerLabel}</td>
                      <td className="px-4 py-3">{b.motorcycles?.brand} {b.motorcycles?.model}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(b.start_date)} → {formatDate(b.end_date)}</td>
                      <td className="px-4 py-3 tabular-nums">{formatIDR(b.total_price)}</td>
                      <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                      <td className="px-4 py-3"><StatusBadge status={b.payment_status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <div className="space-y-3 md:hidden">
            {data.map((b: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
              const customerLabel = b.profiles?.full_name || b.offline_customer_name || b.profiles?.email || "Walk-in";
              return (
                <Link key={b.id} href={`/admin/bookings/${b.id}`}>
                  <Card className="mb-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{b.motorcycles?.brand} {b.motorcycles?.model}</p>
                        <p className="text-xs text-muted-foreground">{b.booking_reference} · {customerLabel}</p>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">{formatDate(b.start_date)} → {formatDate(b.end_date)}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{formatIDR(b.total_price)}</span>
                      <div className="flex items-center gap-1.5">
                        {b.source && b.source !== "online" && (
                          <Badge tone={b.source === "offline_owner" ? "violet" : "brand"}>
                            {b.source === "offline_owner" ? "Owner offline" : "Offline"}
                          </Badge>
                        )}
                        <StatusBadge status={b.payment_status} />
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
