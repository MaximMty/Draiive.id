import type { Metadata } from "next";
import Link from "next/link";
import { Bike, CalendarClock, Wrench } from "lucide-react";
import { BikeImage } from "@/components/brand/bike-image";
import { OfflineBookingDialog } from "@/components/booking/offline-booking-dialog";
import { StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "My fleet" };

export default async function OwnerFleetPage() {
  const profile = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  const [{ data: bikes }, { data: services }] = await Promise.all([
    supabase
      .from("motorcycles")
      .select("id, brand, model, year, plate_number, status, is_active, daily_price, weekly_price, monthly_price, deposit_amount, mileage, engine_capacity, motorcycle_images(storage_path, is_primary, sort_order)")
      .eq("owner_id", profile.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("service_records")
      .select("motorcycle_id, service_date, next_service_date")
      .order("service_date", { ascending: false }),
  ]);

  const latestService = new Map<string, { service_date: string; next_service_date: string | null }>();
  for (const s of services ?? []) {
    if (!latestService.has(s.motorcycle_id)) latestService.set(s.motorcycle_id, s);
  }

  const activeBikes = (bikes ?? []).filter((b) => b.is_active).map((b) => ({
    id: b.id,
    label: `${b.brand} ${b.model} · ${b.plate_number}`,
    daily_price: Number(b.daily_price),
    weekly_price: b.weekly_price ? Number(b.weekly_price) : null,
    monthly_price: b.monthly_price ? Number(b.monthly_price) : null,
    deposit_amount: Number(b.deposit_amount),
  }));

  return (
    <>
      <PageHeader
        title="My fleet"
        description="Monitor your motorcycles managed by Draiive and block dates for offline rentals."
        actions={<OfflineBookingDialog mode="owner" bikes={activeBikes} />}
      />

      {!bikes?.length ? (
        <EmptyState
          icon={<Bike className="size-5" />}
          title="No motorcycles registered under your account"
          description="Only Draiive administrators register motorcycles. Once your bike is onboarded it will appear here."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {bikes.map((b: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
            const imgs = [...(b.motorcycle_images ?? [])].sort((a: any, c: any) => Number(c.is_primary) - Number(a.is_primary) || a.sort_order - c.sort_order); // eslint-disable-line @typescript-eslint/no-explicit-any
            const svc = latestService.get(b.id);
            return (
              <Link key={b.id} href={`/owner/fleet/${b.id}`} className="group">
                <Card className="overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                  <div className="relative aspect-[16/10]">
                    <BikeImage path={imgs[0]?.storage_path} alt={`${b.brand} ${b.model}`} className="absolute inset-0" />
                    <div className="absolute left-3 top-3">
                      <StatusBadge status={b.status} className="bg-white/90 backdrop-blur" />
                    </div>
                  </div>
                  <div className="space-y-3 p-4 sm:p-5">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{b.brand}</p>
                      <h2 className="text-lg font-semibold">{b.model}</h2>
                      <p className="text-xs text-muted-foreground">{b.year} · {b.engine_capacity} cc · <span className="font-mono">{b.plate_number}</span></p>
                    </div>
                    <dl className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                      <div className="flex items-center justify-between">
                        <dt className="inline-flex items-center gap-1.5"><Wrench className="size-3.5" /> Last service</dt>
                        <dd className="font-medium text-foreground">{svc ? formatDate(svc.service_date) : "None yet"}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="inline-flex items-center gap-1.5"><CalendarClock className="size-3.5" /> Next service</dt>
                        <dd className="font-medium text-foreground">{svc?.next_service_date ? formatDate(svc.next_service_date) : "Not scheduled"}</dd>
                      </div>
                    </dl>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
