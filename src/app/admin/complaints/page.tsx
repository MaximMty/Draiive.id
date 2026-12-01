import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, MessageSquareWarning, Wrench } from "lucide-react";
import { ComplaintTriageForm } from "@/components/operations/complaint-triage";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/server";
import { COMPLAINT_STATUSES } from "@/types/db";
import { formatDateTime, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Complaints" };

export default async function AdminComplaintsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();

  let q = supabase
    .from("complaints")
    .select("*, motorcycles(id, brand, model, plate_number), profiles!complaints_customer_id_fkey(full_name, email, phone), bookings(booking_reference)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (sp.status && COMPLAINT_STATUSES.includes(sp.status as (typeof COMPLAINT_STATUSES)[number])) {
    q = q.eq("status", sp.status);
  }
  const [{ data: complaints }, { data: atts }] = await Promise.all([
    q,
    supabase.from("attachments").select("id, related_id").eq("related_type", "complaint"),
  ]);

  const attMap = new Map<string, string[]>();
  for (const a of atts ?? []) {
    const l = attMap.get(a.related_id) ?? [];
    l.push(a.id);
    attMap.set(a.related_id, l);
  }

  return (
    <>
      <PageHeader title="Complaints" description="Review rider reports, assign severity, resolve issues and create linked maintenance." />

      <form className="mb-5 flex flex-wrap gap-3">
        <Select name="status" defaultValue={sp.status ?? ""} className="w-52" aria-label="Filter status">
          <option value="">All statuses</option>
          {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </Select>
        <Button type="submit" variant="dark">Filter</Button>
      </form>

      {!complaints?.length ? (
        <EmptyState icon={<MessageSquareWarning className="size-5" />} title="No complaints found" description="Customer complaints and safety issues appear here." />
      ) : (
        <div className="space-y-4">
          {complaints.map((c: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
            const photos = attMap.get(c.id) ?? [];
            return (
              <Card key={c.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/fleet/${c.motorcycle_id}`} className="font-semibold hover:underline">
                        {c.motorcycles?.brand} {c.motorcycles?.model} ({c.motorcycles?.plate_number})
                      </Link>
                      <Badge>{titleCase(c.category)}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Reported by {c.profiles?.full_name || c.profiles?.email} ({c.profiles?.phone ?? "no phone"})
                      {c.bookings?.booking_reference ? ` · ${c.bookings.booking_reference}` : ""}
                      {" · "}{formatDateTime(c.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.severity === "critical" || c.severity === "high" ? "red" : "amber"}>{titleCase(c.severity)}</Badge>
                    <StatusBadge status={c.status === "resolved" || c.status === "closed" ? "completed" : c.status === "in_progress" ? "approved" : "pending"} />
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/admin/maintenance?bike=${c.motorcycle_id}&complaint=${c.id}`}><Wrench /> Log service</Link>
                    </Button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed">{c.description}</p>

                {photos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {photos.map((pid, idx) => (
                      <a key={pid} href={`/api/files/${pid}`} target="_blank" rel="noopener noreferrer"
                         className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-brand-600 hover:underline">
                        Attachment {idx + 1} <ExternalLink className="size-3" />
                      </a>
                    ))}
                  </div>
                )}

                <ComplaintTriageForm
                  id={c.id}
                  initialSeverity={c.severity}
                  initialStatus={c.status}
                  initialNotes={c.resolution_notes ?? ""}
                />
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
