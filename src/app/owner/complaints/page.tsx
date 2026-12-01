import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquareWarning } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { formatDateTime, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Complaints" };

export default async function OwnerComplaintsPage() {
  const profile = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  const [{ data: bikes }, { data: complaints }] = await Promise.all([
    supabase.from("motorcycles").select("id, brand, model, plate_number").eq("owner_id", profile.id),
    supabase.from("complaints").select("*").order("created_at", { ascending: false }),
  ]);

  const bikeMap = new Map((bikes ?? []).map((b) => [b.id, b]));
  const ownComplaints = (complaints ?? []).filter((c) => bikeMap.has(c.motorcycle_id));

  return (
    <>
      <PageHeader title="Complaints" description="Customer issues reported on your motorcycles and their resolution status." />
      {!ownComplaints.length ? (
        <EmptyState icon={<MessageSquareWarning className="size-5" />} title="No complaints" description="None of your motorcycles have customer complaints recorded." />
      ) : (
        <div className="space-y-4">
          {ownComplaints.map((c) => {
            const b = bikeMap.get(c.motorcycle_id);
            return (
              <Card key={c.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/owner/fleet/${c.motorcycle_id}?tab=complaints`} className="font-semibold hover:underline">
                      {b ? `${b.brand} ${b.model} (${b.plate_number})` : "Motorcycle"}
                    </Link>
                    <p className="text-xs text-muted-foreground">{titleCase(c.category)} · {formatDateTime(c.created_at)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Badge tone={c.severity === "critical" || c.severity === "high" ? "red" : "amber"}>{titleCase(c.severity)}</Badge>
                    <StatusBadge status={c.status === "resolved" || c.status === "closed" ? "completed" : c.status === "in_progress" ? "approved" : "pending"} />
                  </div>
                </div>
                <p className="text-sm leading-relaxed">{c.description}</p>
                {c.resolution_notes && (
                  <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                    <span className="font-semibold">Resolution notes:</span> {c.resolution_notes}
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
