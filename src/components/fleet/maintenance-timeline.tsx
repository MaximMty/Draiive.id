import { ExternalLink, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, EmptyState } from "@/components/ui/card";
import { formatDate, formatIDR, titleCase } from "@/lib/utils";

export interface TimelineRecord {
  id: string;
  service_type: string;
  description: string | null;
  service_date: string;
  mileage: number | null;
  cost: number;
  service_provider: string | null;
  next_service_date: string | null;
  next_service_mileage: number | null;
  bike_label?: string;
  attachments?: { id: string; label: string | null }[];
}

export function MaintenanceTimeline({ records, emptyText = "No service records logged yet." }: { records: TimelineRecord[]; emptyText?: string }) {
  if (!records.length) {
    return <EmptyState icon={<Wrench className="size-5" />} title="No maintenance history" description={emptyText} />;
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-border pl-6">
      {records.map((r) => (
        <li key={r.id} className="relative">
          <span className="absolute -left-[31px] top-5 grid size-3.5 place-items-center rounded-full bg-brand-500 ring-4 ring-surface" />
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{titleCase(r.service_type)}</h3>
                  {r.bike_label && <Badge tone="grey">{r.bike_label}</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(r.service_date)}
                  {r.mileage != null ? ` · ${r.mileage.toLocaleString("id-ID")} km` : ""}
                  {r.service_provider ? ` · ${r.service_provider}` : ""}
                </p>
              </div>
              <p className="font-display text-base font-semibold tabular-nums">{formatIDR(r.cost)}</p>
            </div>
            {r.description && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{r.description}</p>}
            {(r.next_service_date || r.next_service_mileage) && (
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-800">
                  Next recommended service:
                  {r.next_service_date ? ` ${formatDate(r.next_service_date)}` : ""}
                  {r.next_service_date && r.next_service_mileage ? " or" : ""}
                  {r.next_service_mileage ? ` ${r.next_service_mileage.toLocaleString("id-ID")} km` : ""}
                </span>
              </div>
            )}
            {r.attachments && r.attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {r.attachments.map((a, idx) => (
                  <a
                    key={a.id}
                    href={`/api/files/${a.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-brand-600 hover:underline"
                  >
                    {a.label ? titleCase(a.label) : `Document ${idx + 1}`} <ExternalLink className="size-3" />
                  </a>
                ))}
              </div>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}
