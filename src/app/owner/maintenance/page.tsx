import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { MaintenanceTimeline } from "@/components/fleet/maintenance-timeline";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDate, todayBali } from "@/lib/utils";

export const metadata: Metadata = { title: "Maintenance" };

export default async function OwnerMaintenancePage() {
  const profile = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  const [{ data: bikes }, { data: services }, { data: atts }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, plate_number, mileage").eq("owner_id", profile.id),
    supabase.from("service_records").select("*").order("service_date", { ascending: false }),
    supabase.from("attachments").select("id, related_id, label").eq("related_type", "service_record"),
  ]);

  const bikeMap = new Map((bikes ?? []).map((b) => [b.id, b]));
  const ownServices = (services ?? []).filter((s) => bikeMap.has(s.motorcycle_id));

  const attMap = new Map<string, { id: string; label: string | null }[]>();
  for (const a of atts ?? []) {
    const l = attMap.get(a.related_id) ?? [];
    l.push({ id: a.id, label: a.label });
    attMap.set(a.related_id, l);
  }

  const soon = todayBali(14);
  const latestByBike = new Map<string, (typeof ownServices)[number]>();
  for (const s of ownServices) {
    if (!latestByBike.has(s.motorcycle_id)) latestByBike.set(s.motorcycle_id, s);
  }
  const reminders = (bikes ?? []).flatMap((b) => {
    const rec = latestByBike.get(b.id);
    if (!rec) return [];
    const dueByDate = Boolean(rec.next_service_date && rec.next_service_date <= soon);
    const dueByKm = Boolean(rec.next_service_mileage && b.mileage >= rec.next_service_mileage - 300);
    return dueByDate || dueByKm ? [{ bike: b, rec }] : [];
  });

  return (
    <>
      <PageHeader
        title="Maintenance history"
        description="Official service logs and upcoming maintenance reminders across your fleet."
      />

      {reminders.length > 0 && (
        <Card className="mb-6 border-amber-200 bg-amber-50/70 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertCircle className="size-4" /> Upcoming service reminders ({reminders.length})
          </h2>
          <ul className="space-y-2 text-sm text-amber-900">
            {reminders.map(({ bike, rec }) => (
              <li key={bike.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/owner/fleet/${bike.id}?tab=service`} className="font-medium hover:underline">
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

      <MaintenanceTimeline
        records={ownServices.map((s) => {
          const b = bikeMap.get(s.motorcycle_id);
          return {
            ...s,
            cost: Number(s.cost),
            bike_label: b ? `${b.brand} ${b.model} · ${b.plate_number}` : undefined,
            attachments: attMap.get(s.id) ?? [],
          };
        })}
      />
    </>
  );
}
