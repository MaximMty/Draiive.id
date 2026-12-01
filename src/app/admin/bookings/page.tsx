import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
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
    .select("id, booking_reference, status, payment_status, start_date, end_date, total_price, created_at, motorcycles(brand, model, plate_number), profiles!bookings_customer_id_fkey(full_name, email)")
    .order("created_at", { ascending: false }).limit(200);
  if (sp.status && STATUSES.includes(sp.status)) q = q.eq("status", sp.status);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("start_date", sp.from);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("start_date", sp.to);
  const { data, error } = await q;

  return (
    <>
      <PageHeader title="Bookings" description="Review requests, confirm payments and manage rentals." />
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
        <EmptyState title="No bookings found" description="Requests from customers appear here as soon as they're submitted." />
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Motorcycle</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Payment</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.map((b: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
                  <tr key={b.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-4 py-3 font-medium"><Link href={`/admin/bookings/${b.id}`} className="hover:underline">{b.booking_reference}</Link></td>
                    <td className="px-4 py-3">{b.profiles?.full_name || b.profiles?.email}</td>
                    <td className="px-4 py-3">{b.motorcycles?.brand} {b.motorcycles?.model}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(b.start_date)} → {formatDate(b.end_date)}</td>
                    <td className="px-4 py-3 tabular-nums">{formatIDR(b.total_price)}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                    <td className="px-4 py-3"><StatusBadge status={b.payment_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {data.map((b: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
              <Link key={b.id} href={`/admin/bookings/${b.id}`}>
                <Card className="mb-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-semibold">{b.motorcycles?.brand} {b.motorcycles?.model}</p><p className="text-xs text-muted-foreground">{b.booking_reference} · {b.profiles?.full_name}</p></div>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">{formatDate(b.start_date)} → {formatDate(b.end_date)}</p>
                  <div className="mt-2 flex items-center justify-between"><span className="font-semibold">{formatIDR(b.total_price)}</span><StatusBadge status={b.payment_status} /></div>
                </Card>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
