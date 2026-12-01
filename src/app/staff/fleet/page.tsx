import type { Metadata } from "next";
import { MotorcycleForm } from "@/components/fleet/motorcycle-form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff · Fleet" };

export default async function StaffFleetPage() {
  const profile = await requireRole(["staff", "admin"]);
  const canRegister = profile.role === "admin" || profile.staff_permissions.includes("fleet_register");
  const supabase = await createClient();

  const [{ data: bikes }, { data: owners }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, year, plate_number, status, ownership_type, daily_price, mileage").order("brand"),
    canRegister
      ? supabase.from("profiles").select("id, full_name, email").eq("role", "owner").eq("is_active", true).order("full_name")
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <>
      <PageHeader title="Fleet status" description="Live status and odometer readings across all Draiive-managed motorcycles." />

      {canRegister && (
        <details className="mb-6 rounded-2xl border border-border bg-white shadow-card">
          <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">+ Register a new motorcycle</summary>
          <div className="border-t border-border p-5">
            <MotorcycleForm owners={owners ?? []} />
          </div>
        </details>
      )}

      {!bikes?.length ? (
        <EmptyState title="No motorcycles in fleet" />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {bikes.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm">
              <div>
                <p className="font-semibold">{b.brand} {b.model} <span className="font-mono text-xs text-muted-foreground">{b.plate_number}</span></p>
                <p className="text-xs text-muted-foreground">{b.year} · {b.mileage.toLocaleString("id-ID")} km · {formatIDR(b.daily_price)}/day</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={b.ownership_type === "company" ? "brand" : "blue"}>{b.ownership_type}</Badge>
                <StatusBadge status={b.status} />
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
