import type { Metadata } from "next";
import { ExternalLink, MessageSquareWarning } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ComplaintForm } from "@/components/customer/complaint-form";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports & issues" };

export default async function MyReportsPage() {
  const supabase = await createClient();
  const [{ data: bookings }, { data: complaints }, { data: atts }] = await Promise.all([
    supabase
      .from("customer_bookings")
      .select("id, booking_reference, brand, model, status")
      .in("status", ["confirmed", "active", "completed"])
      .order("created_at", { ascending: false }),
    supabase.from("customer_complaints").select("*").order("created_at", { ascending: false }),
    supabase.from("attachments").select("id, related_id, label").eq("related_type", "complaint"),
  ]);

  const attMap = new Map<string, { id: string; label: string | null }[]>();
  for (const a of atts ?? []) {
    const list = attMap.get(a.related_id) ?? [];
    list.push({ id: a.id, label: a.label });
    attMap.set(a.related_id, list);
  }

  return (
    <>
      <PageHeader title="Reports & issues" description="Let us know immediately about any mechanical, safety or rental issue." />

      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">Submit a new report</h2>
          {!bookings?.length ? (
            <p className="text-sm text-muted-foreground">You can submit a report once you have a confirmed, active or completed rental.</p>
          ) : (
            <ComplaintForm
              bookings={bookings.map((b) => ({
                id: b.id,
                booking_reference: b.booking_reference,
                bike_label: `${b.brand} ${b.model}`,
              }))}
            />
          )}
        </Card>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Your submitted reports</h2>
          {!complaints?.length ? (
            <EmptyState icon={<MessageSquareWarning className="size-5" />} title="No reports submitted" description="Everything running smoothly? Glad to hear it." />
          ) : (
            complaints.map((c) => {
              const photos = attMap.get(c.id) ?? [];
              return (
                <Card key={c.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{c.brand} {c.model}</p>
                      <p className="text-xs text-muted-foreground">{c.booking_reference ?? "Rental"} · {formatDateTime(c.created_at)}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Badge tone={c.severity === "critical" || c.severity === "high" ? "red" : "amber"}>{titleCase(c.severity)}</Badge>
                      <StatusBadge status={c.status === "resolved" || c.status === "closed" ? "completed" : c.status === "in_progress" ? "approved" : "pending"} />
                    </div>
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titleCase(c.category)}</p>
                  <p className="text-sm leading-relaxed">{c.description}</p>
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
                  {c.resolution_notes && (
                    <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                      <span className="font-semibold">Resolution:</span> {c.resolution_notes}
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}
