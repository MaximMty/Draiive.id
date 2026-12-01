import type { Metadata } from "next";
import { MaintenanceForm } from "@/components/operations/maintenance-form";
import { MaintenanceTimeline } from "@/components/fleet/maintenance-timeline";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Staff · Maintenance" };

export default async function StaffMaintenancePage() {
  await requireRole(["staff", "admin"], { permission: "maintenance" });
  const supabase = await createClient();

  const [{ data: bikes }, { data: records }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, plate_number, mileage").order("brand"),
    supabase.from("service_records").select("*").order("service_date", { ascending: false }).limit(60),
  ]);
  const bikeMap = new Map((bikes ?? []).map((b) => [b.id, b]));

  return (
    <>
      <PageHeader title="Maintenance" description="Create service records and schedule next maintenance intervals." />
      <Card className="mb-8 p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">Log maintenance</h2>
        <MaintenanceForm bikes={(bikes ?? []).map((b) => ({ id: b.id, label: `${b.brand} ${b.model} · ${b.plate_number}`, mileage: b.mileage }))} />
      </Card>
      <MaintenanceTimeline
        records={(records ?? []).map((r) => {
          const b = bikeMap.get(r.motorcycle_id);
          return { ...r, cost: Number(r.cost), bike_label: b ? `${b.brand} ${b.model} · ${b.plate_number}` : undefined };
        })}
      />
    </>
  );
}
