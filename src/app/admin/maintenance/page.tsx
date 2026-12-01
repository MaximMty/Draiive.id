import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { MaintenanceForm } from "@/components/operations/maintenance-form";
import { MaintenanceTimeline } from "@/components/fleet/maintenance-timeline";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayBali } from "@/lib/utils";

export const metadata: Metadata = { title: "Maintenance" };

export default async function AdminMaintenancePage({
  searchParams,
}: { searchParams: Promise<{ bike?: string; complaint?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: bikes }, { data: records }, { data: complaints }, { data: atts }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, plate_number, mileage, is_active").order("brand"),
    supabase.from("service_records").select("*").order("service_date", { ascending: false }).limit(100),
    supabase.from("complaints").select("id, category, description, motorcycles(brand, model)").in("status", ["open", "in_progress"]).order("created_at", { ascending: false }),
    supabase.from("attachments").select("id, related_id, label").eq("related_type", "service_record"),
  ]);

  const bikeMap = new Map((bikes ?? []).map((b) => [b.id, b]));
  const attMap = new Map<string, { id: string; label: string | null }[]>();
  for (const a of atts ?? []) {
    const l = attMap.get(a.related_id) ?? [];
    l.push({ id: a.id, label: a.label });
    attMap.set(a.related_id, l);
  }

  const soon = todayBali(14);
  const latestByBike = new Map<string, (NonNullable<typeof records>)[number]>();
  for (const r of records ?? []) {
    if (!latestByBike.has(r.motorcycle_id)) latestByBike.set(r.motorcycle_id, r);
  }
  const reminders = (bikes ?? []).flatMap((b) => {
    if (!b.is_active) return [];
    const rec = latestByBike.get(b.id);
    if (!rec) return [];
    const byDate = Boolean(rec.next_service_date && rec.next_service_date <= soon);
    const byKm = Boolean(rec.next_service_mileage && b.mileage >= rec.next_service_mileage - 300);
    return byDate || byKm ? [{ bike: b, rec }] : [];
  });

  return (
    <>
      <PageHeader title="Maintenance" description="Record official service logs and monitor service reminders across the fleet." />

      {reminders.length > 0 && (
        <Card className="mb-6 border-amber-200 bg-amber-50/70 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertCircle className="size-4" /> Service due soon ({reminders.length})
          </h2>
          <ul className="space-y-2 text-sm text-amber-900">
            {reminders.map(({ bike, rec }) => (
              <li key={bike.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/fleet/${bike.id}`} className="font-medium hover:underline">
                  {bike.brand} {bike.model} ({bike.plate_number})
                </Link>
                <span className="text-xs">
                  {rec.next_service_date ? `Due ${formatDate(rec.next_service_date)}` : ""}
                  {rec.next_service_mileage ? ` · Next at ${rec.next_service_mileage.toLocaleString("id-ID")} km (now ${bike.mileage.toLocaleString("id-ID")} km)` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mb-8 p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">Log new maintenance record</h2>
        <MaintenanceForm
          bikes={(bikes ?? []).map((b) => ({ id: b.id, label: `${b.brand} ${b.model} · ${b.plate_number}`, mileage: b.mileage }))}
          complaints={(complaints ?? []).map((c: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
            id: c.id,
            label: `${c.motorcycles?.brand ?? ""} ${c.motorcycles?.model ?? ""} — ${c.description.slice(0, 50)}`,
          }))}
          defaultBikeId={sp.bike}
          defaultComplaintId={sp.complaint}
        />
      </Card>

      <h2 className="mb-4 text-lg font-semibold">Service history</h2>
      <MaintenanceTimeline
        records={(records ?? []).map((r) => {
          const b = bikeMap.get(r.motorcycle_id);
          return {
            ...r,
            cost: Number(r.cost),
            bike_label: b ? `${b.brand} ${b.model} · ${b.plate_number}` : undefined,
            attachments: attMap.get(r.id) ?? [],
          };
        })}
      />
    </>
  );
}
