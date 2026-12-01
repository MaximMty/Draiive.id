import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { MotorcycleForm } from "@/components/fleet/motorcycle-form";
import { ImageManager } from "@/components/fleet/image-manager";
import { MotorcycleDocumentManager, type MotoDoc } from "@/components/fleet/document-manager";
import { FleetStatusControls } from "@/components/fleet/status-controls";
import { StatusBadge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatIDR, titleCase } from "@/lib/utils";
import type { Motorcycle, MotorcycleImage } from "@/types/db";

export const metadata: Metadata = { title: "Motorcycle" };

export default async function AdminMotorcyclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();

  const [{ data: bike }, { data: owners }, { data: images }, { data: docs }, { data: services }, { data: bookings }] = await Promise.all([
    supabase.from("motorcycles").select("*").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("id, full_name, email").eq("role", "owner").eq("is_active", true).order("full_name"),
    supabase.from("motorcycle_images").select("*").eq("motorcycle_id", id).order("is_primary", { ascending: false }).order("sort_order"),
    supabase.from("motorcycle_documents").select("id, document_type, expiry_date, created_at").eq("motorcycle_id", id).order("created_at", { ascending: false }),
    supabase.from("service_records").select("id, service_type, service_date, cost, mileage, next_service_date").eq("motorcycle_id", id).order("service_date", { ascending: false }).limit(5),
    supabase.from("bookings").select("id, booking_reference, status, start_date, end_date, total_price").eq("motorcycle_id", id).order("start_date", { ascending: false }).limit(5),
  ]);
  if (!bike) notFound();
  const m = bike as Motorcycle;

  return (
    <>
      <Link href="/admin/fleet" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Fleet</Link>
      <PageHeader
        title={`${m.brand} ${m.model}`}
        description={`${m.plate_number} · ${m.ownership_type === "company" ? "Company-owned" : "Externally owned"}`}
        actions={m.is_published && m.is_active ? (
          <Link href={`/bikes/${m.id}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">View public page <ExternalLink className="size-3.5" /></Link>
        ) : undefined}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <ImageManager motorcycleId={m.id} images={(images ?? []) as MotorcycleImage[]} />
          <MotorcycleDocumentManager motorcycleId={m.id} docs={(docs ?? []) as MotoDoc[]} />
          <MotorcycleForm motorcycle={m} owners={owners ?? []} />
        </div>

        <aside className="space-y-6">
          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between"><h2 className="font-semibold">Status</h2><StatusBadge status={m.status} /></div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Status is derived automatically from bookings, maintenance and open safety issues — it can&apos;t be edited directly.
            </p>
            <FleetStatusControls id={m.id} maintenance={m.maintenance_mode} active={m.is_active} />
            <dl className="space-y-2 border-t border-border pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Mileage</dt><dd>{m.mileage.toLocaleString("id-ID")} km</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Daily price</dt><dd>{formatIDR(m.daily_price)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Registered</dt><dd>{formatDate(m.created_at)}</dd></div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Recent bookings</h2>
            {!bookings?.length ? <p className="text-sm text-muted-foreground">No bookings yet.</p> : (
              <ul className="space-y-3">
                {bookings.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/bookings/${b.id}`} className="flex items-center justify-between gap-2 text-sm hover:underline">
                      <span><span className="font-medium">{b.booking_reference}</span><br /><span className="text-xs text-muted-foreground">{formatDate(b.start_date)} → {formatDate(b.end_date)}</span></span>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Recent service</h2>
              <Link href={`/admin/maintenance?bike=${m.id}`} className="text-xs font-semibold text-brand-600 hover:underline">Log service</Link>
            </div>
            {!services?.length ? <p className="text-sm text-muted-foreground">No service records yet.</p> : (
              <ul className="space-y-3 text-sm">
                {services.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <span><span className="font-medium">{titleCase(s.service_type)}</span><br /><span className="text-xs text-muted-foreground">{formatDate(s.service_date)}{s.mileage ? ` · ${s.mileage} km` : ""}</span></span>
                    <span className="text-muted-foreground">{formatIDR(s.cost)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
