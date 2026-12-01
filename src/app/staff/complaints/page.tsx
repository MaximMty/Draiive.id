import type { Metadata } from "next";
import { MessageSquareWarning } from "lucide-react";
import { ComplaintTriageForm } from "@/components/operations/complaint-triage";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDateTime, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff · Complaints" };

export default async function StaffComplaintsPage() {
  await requireRole(["staff", "admin"], { permission: "complaints" });
  const supabase = await createClient();
  const { data: complaints } = await supabase
    .from("complaints")
    .select("*, motorcycles(brand, model, plate_number), profiles!complaints_customer_id_fkey(full_name, phone)")
    .order("created_at", { ascending: false })
    .limit(60);

  return (
    <>
      <PageHeader title="Complaints" description="Review and resolve customer complaints." />
      {!complaints?.length ? (
        <EmptyState icon={<MessageSquareWarning className="size-5" />} title="No complaints" />
      ) : (
        <div className="space-y-4">
          {complaints.map((c: any) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
            <Card key={c.id} className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.motorcycles?.brand} {c.motorcycles?.model} ({c.motorcycles?.plate_number})</p>
                  <p className="text-xs text-muted-foreground">{titleCase(c.category)} · {c.profiles?.full_name || "Customer"} · {formatDateTime(c.created_at)}</p>
                </div>
                <div className="flex gap-1.5">
                  <Badge tone={c.severity === "critical" || c.severity === "high" ? "red" : "amber"}>{titleCase(c.severity)}</Badge>
                  <StatusBadge status={c.status === "resolved" || c.status === "closed" ? "completed" : c.status === "in_progress" ? "approved" : "pending"} />
                </div>
              </div>
              <p className="text-sm leading-relaxed">{c.description}</p>
              <ComplaintTriageForm id={c.id} initialSeverity={c.severity} initialStatus={c.status} initialNotes={c.resolution_notes ?? ""} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
