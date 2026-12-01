import type { Metadata } from "next";
import { ClipboardCheck, ExternalLink } from "lucide-react";
import { InspectionForm } from "@/components/operations/inspection-form";
import { Badge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Inspections" };

export default async function AdminInspectionsPage() {
  const supabase = await createClient();
  const [{ data: bikes }, { data: bookings }, { data: inspections }, { data: atts }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, plate_number, mileage").order("brand"),
    supabase.from("bookings").select("id, booking_reference, motorcycle_id, motorcycles(brand, model)").in("status", ["confirmed", "active", "completed"]).order("created_at", { ascending: false }).limit(60),
    supabase.from("inspections").select("*, motorcycles(brand, model, plate_number), bookings(booking_reference), profiles!inspections_performed_by_fkey(full_name)").order("created_at", { ascending: false }).limit(80),
    supabase.from("attachments").select("id, related_id, owner_visible").eq("related_type", "inspection"),
  ]);

  const attMap = new Map<string, { id: string; owner_visible: boolean }[]>();
  for (const a of atts ?? []) {
    const l = attMap.get(a.related_id) ?? [];
    l.push({ id: a.id, owner_visible: a.owner_visible });
    attMap.set(a.related_id, l);
  }

  return (
    <>
      <PageHeader title="Inspections" description="Document motorcycle condition, mileage, fuel level and photos before and after rentals." />

      <Card className="mb-8 p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">Record inspection</h2>
        <InspectionForm
          bikes={(bikes ?? []).map((b) => ({ id: b.id, label: `${b.brand} ${b.model} · ${b.plate_number}`, mileage: b.mileage }))}
          bookings={(bookings ?? []).map((b: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
            id: b.id,
            motorcycle_id: b.motorcycle_id,
            label: `${b.booking_reference} · ${b.motorcycles?.brand ?? ""} ${b.motorcycles?.model ?? ""}`,
          }))}
        />
      </Card>

      <h2 className="mb-4 text-lg font-semibold">Inspection log</h2>
      {!inspections?.length ? (
        <EmptyState icon={<ClipboardCheck className="size-5" />} title="No inspections recorded yet" description="Before- and after-rental inspections will appear here." />
      ) : (
        <div className="space-y-4">
          {inspections.map((ins: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
            const photos = attMap.get(ins.id) ?? [];
            return (
              <Card key={ins.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">
                      {ins.motorcycles?.brand} {ins.motorcycles?.model} ({ins.motorcycles?.plate_number})
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {titleCase(ins.inspection_type)}
                      {ins.bookings?.booking_reference ? ` · ${ins.bookings.booking_reference}` : ""}
                      {" · "}Inspector: {ins.profiles?.full_name || "Staff"} · {formatDateTime(ins.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ins.mileage != null && <Badge>{ins.mileage.toLocaleString("id-ID")} km</Badge>}
                    {ins.fuel_level != null && <Badge tone="blue">Fuel {ins.fuel_level}%</Badge>}
                  </div>
                </div>
                {ins.condition_notes && <p className="text-sm"><span className="font-medium">Condition:</span> {ins.condition_notes}</p>}
                {ins.existing_damage && <p className="text-sm text-amber-900"><span className="font-medium">Existing damage:</span> {ins.existing_damage}</p>}
                {photos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {photos.map((p, i) => (
                      <a key={p.id} href={`/api/files/${p.id}`} target="_blank" rel="noopener noreferrer"
                         className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-brand-600 hover:underline">
                        Photo {i + 1}{p.owner_visible ? " (Owner visible)" : ""} <ExternalLink className="size-3" />
                      </a>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
