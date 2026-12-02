import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck, ExternalLink, MessageSquareWarning } from "lucide-react";
import { BikeGallery } from "@/components/brand/bike-gallery";
import { OfflineBookingDialog } from "@/components/booking/offline-booking-dialog";
import { OwnerOfflineActions } from "@/components/booking/owner-offline-actions";
import { MaintenanceTimeline } from "@/components/fleet/maintenance-timeline";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { cn, formatDate, formatDateTime, formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Motorcycle profile" };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "rentals", label: "Rental history" },
  { id: "service", label: "Service history" },
  { id: "complaints", label: "Complaints" },
  { id: "inspections", label: "Inspections" },
  { id: "earnings", label: "Earnings" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default async function OwnerMotorcycleDetailPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const profile = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  // RLS ensures owners can ONLY read their own motorcycle; .eq("owner_id", profile.id) enforces the same for admins previewing.
  const { data: bike } = await supabase
    .from("motorcycles")
    .select("*, motorcycle_images(storage_path, is_primary, sort_order)")
    .eq("id", id)
    .eq("owner_id", profile.id)
    .maybeSingle();

  if (!bike) notFound();

  const tab: TabId = TABS.some((t) => t.id === rawTab) ? (rawTab as TabId) : "overview";

  const [{ data: rentals }, { data: services }, { data: complaints }, { data: inspections }, { data: attachments }, { data: payouts }] =
    await Promise.all([
      supabase.from("owner_rentals").select("*").eq("motorcycle_id", id).order("start_date", { ascending: false }),
      supabase.from("service_records").select("*").eq("motorcycle_id", id).order("service_date", { ascending: false }),
      supabase.from("complaints").select("*").eq("motorcycle_id", id).order("created_at", { ascending: false }),
      supabase.from("inspections").select("*").eq("motorcycle_id", id).order("created_at", { ascending: false }),
      // RLS only returns attachments with owner_visible = true on this owner's bike.
      supabase.from("attachments").select("id, related_type, related_id, label, file_type"),
      supabase.from("owner_payouts").select("*").eq("owner_id", profile.id),
    ]);

  const attByRelated = new Map<string, { id: string; label: string | null }[]>();
  for (const a of attachments ?? []) {
    const key = `${a.related_type}:${a.related_id}`;
    const list = attByRelated.get(key) ?? [];
    list.push({ id: a.id, label: a.label });
    attByRelated.set(key, list);
  }

  const bookingIds = new Set((rentals ?? []).map((r) => r.id));
  const bikePayouts = (payouts ?? []).filter((p) => bookingIds.has(p.booking_id));
  const gross = (rentals ?? []).reduce((s, r) => s + Number(r.gross_revenue), 0);
  const commission = (rentals ?? []).reduce((s, r) => s + Number(r.est_commission), 0);
  const ownerShare = (rentals ?? []).reduce((s, r) => s + Number(r.est_owner_amount), 0);

  const imgPaths = [...((bike as any).motorcycle_images ?? [])] // eslint-disable-line @typescript-eslint/no-explicit-any
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    .map((i) => i.storage_path as string);

  return (
    <>
      <Link href="/owner/fleet" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> My fleet
      </Link>
      <PageHeader
        title={`${bike.brand} ${bike.model}`}
        description={`${bike.year} · ${bike.engine_capacity} cc · ${bike.plate_number}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={bike.status} />
            {bike.is_active && (
              <OfflineBookingDialog
                mode="owner"
                defaultBikeId={bike.id}
                bikes={[{
                  id: bike.id,
                  label: `${bike.brand} ${bike.model} · ${bike.plate_number}`,
                  daily_price: Number(bike.daily_price),
                  weekly_price: bike.weekly_price ? Number(bike.weekly_price) : null,
                  monthly_price: bike.monthly_price ? Number(bike.monthly_price) : null,
                  deposit_amount: Number(bike.deposit_amount),
                }]}
              />
            )}
          </div>
        }
      />

      <nav aria-label="Motorcycle sections" className="mb-6 flex gap-1.5 overflow-x-auto border-b border-border pb-3 scrollbar-none">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/owner/fleet/${id}?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-xl px-4 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "bg-ink text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <BikeGallery paths={imgPaths} alt={`${bike.brand} ${bike.model}`} />
          <div className="space-y-4">
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Specifications & rates</h2>
              <dl className="divide-y divide-border text-sm">
                {[
                  ["Plate number", bike.plate_number],
                  ["Category", titleCase(bike.category)],
                  ["Engine", `${bike.engine_capacity} cc`],
                  ["Transmission", titleCase(bike.transmission)],
                  ["Colour", bike.color ?? "—"],
                  ["Current mileage", `${Number(bike.mileage).toLocaleString("id-ID")} km`],
                  ["Daily rate", formatIDR(bike.daily_price)],
                  ["Weekly rate", bike.weekly_price ? formatIDR(bike.weekly_price) : "—"],
                  ["Monthly rate", bike.monthly_price ? formatIDR(bike.monthly_price) : "—"],
                  ["Published on website", bike.is_published ? "Yes" : "No"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <p className="text-xs text-muted-foreground">
              Registration details, rental rates and official maintenance logs are managed by Draiive administrators.
            </p>
          </div>
        </div>
      )}

      {tab === "rentals" && (
        !rentals?.length ? (
          <EmptyState title="No rental history yet" description="Confirmed, active and completed rentals appear here." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Rider</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Gross revenue</th>
                  <th className="px-4 py-3">Est. your share</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rentals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">
                      {r.booking_reference}
                      {r.source && r.source !== "online" && (
                        <div className="mt-1">
                          <Badge tone={r.source === "offline_owner" ? "violet" : "brand"}>
                            {r.source === "offline_owner" ? "Your offline" : "Offline"}
                          </Badge>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">{r.customer_first_name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(r.start_date)} → {formatDate(r.end_date)}</td>
                    <td className="px-4 py-3">{r.rental_days}</td>
                    <td className="px-4 py-3 tabular-nums">{formatIDR(r.gross_revenue)}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatIDR(r.est_owner_amount)}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3">
                      {r.source === "offline_owner" ? <OwnerOfflineActions bookingId={r.id} status={r.status} /> : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      )}

      {tab === "service" && (
        <MaintenanceTimeline
          records={(services ?? []).map((s) => ({
            ...s,
            cost: Number(s.cost),
            attachments: attByRelated.get(`service_record:${s.id}`) ?? [],
          }))}
        />
      )}

      {tab === "complaints" && (
        !complaints?.length ? (
          <EmptyState icon={<MessageSquareWarning className="size-5" />} title="No complaints" description="No customer complaints have been logged for this motorcycle." />
        ) : (
          <div className="space-y-4">
            {complaints.map((c) => {
              const linkedSvc = (services ?? []).find((s) => s.complaint_id === c.id);
              const photos = attByRelated.get(`complaint:${c.id}`) ?? [];
              return (
                <Card key={c.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{titleCase(c.category)}</p>
                      <p className="text-xs text-muted-foreground">Submitted {formatDateTime(c.created_at)}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Badge tone={c.severity === "critical" || c.severity === "high" ? "red" : "amber"}>{titleCase(c.severity)}</Badge>
                      <StatusBadge status={c.status === "resolved" || c.status === "closed" ? "completed" : c.status === "in_progress" ? "approved" : "pending"} />
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed">{c.description}</p>
                  {c.resolution_notes && (
                    <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                      <span className="font-semibold">Resolution:</span> {c.resolution_notes}
                    </p>
                  )}
                  {linkedSvc && (
                    <p className="text-xs text-muted-foreground">
                      Linked maintenance: <strong className="text-foreground">{titleCase(linkedSvc.service_type)}</strong> on {formatDate(linkedSvc.service_date)} ({formatIDR(linkedSvc.cost)})
                    </p>
                  )}
                  {photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {photos.map((p, i) => (
                        <a key={p.id} href={`/api/files/${p.id}`} target="_blank" rel="noopener noreferrer"
                           className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-brand-600 hover:underline">
                          Photo {i + 1} <ExternalLink className="size-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )
      )}

      {tab === "inspections" && (
        !inspections?.length ? (
          <EmptyState icon={<ClipboardCheck className="size-5" />} title="No inspections yet" description="Before- and after-rental inspections logged by Draiive appear here." />
        ) : (
          <div className="space-y-4">
            {inspections.map((ins) => {
              const photos = attByRelated.get(`inspection:${ins.id}`) ?? [];
              return (
                <Card key={ins.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">{titleCase(ins.inspection_type)} inspection</h3>
                      <p className="text-xs text-muted-foreground">{formatDateTime(ins.created_at)}</p>
                    </div>
                    <div className="flex gap-2 text-xs">
                      {ins.mileage != null && <Badge>{ins.mileage.toLocaleString("id-ID")} km</Badge>}
                      {ins.fuel_level != null && <Badge tone="blue">Fuel {ins.fuel_level}%</Badge>}
                    </div>
                  </div>
                  {ins.condition_notes && <p className="text-sm"><span className="font-medium">Condition:</span> {ins.condition_notes}</p>}
                  {ins.existing_damage && <p className="text-sm text-amber-800"><span className="font-medium">Noted damage:</span> {ins.existing_damage}</p>}
                  {photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {photos.map((p, i) => (
                        <a key={p.id} href={`/api/files/${p.id}`} target="_blank" rel="noopener noreferrer"
                           className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-brand-600 hover:underline">
                          Inspection photo {i + 1} <ExternalLink className="size-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )
      )}

      {tab === "earnings" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Gross rental revenue" value={formatIDR(gross)} />
            <StatCard label="Draiive commission" value={formatIDR(commission)} />
            <StatCard label="Your share" value={formatIDR(ownerShare)} tone="brand" />
          </div>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Recorded payouts for this bike</h2>
            {!bikePayouts.length ? (
              <p className="text-sm text-muted-foreground">Payouts are created automatically once rentals are completed.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {bikePayouts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold tabular-nums">{formatIDR(p.owner_amount)}</p>
                      <p className="text-xs text-muted-foreground">
                        Gross {formatIDR(p.gross_revenue)} − Commission {formatIDR(p.commission_amount)}
                        {p.paid_at ? ` · Paid ${formatDate(p.paid_at)}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={p.payout_status === "paid" ? "paid" : p.payout_status === "pending" ? "pending" : "cancelled"} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
