import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "Motorcycle owners" };

export default async function AdminOwnersPage() {
  const supabase = await createClient();
  const [{ data: owners }, { data: bikes }, { data: payouts }, { data: agreements }] = await Promise.all([
    supabase.from("profiles").select("*").eq("role", "owner").order("full_name"),
    supabase.from("motorcycles").select("id, owner_id").eq("ownership_type", "external"),
    supabase.from("owner_payouts").select("owner_id, owner_amount, payout_status"),
    supabase.from("owner_agreements").select("owner_id, commission_type, commission_value, status").eq("status", "active"),
  ]);

  return (
    <>
      <PageHeader
        title="Motorcycle owners"
        description="External fleet partners, their commission agreements and payout balances. Promote an existing user to Owner under Staff & Roles."
      />

      {!owners?.length ? (
        <EmptyState
          icon={<UserCheck className="size-5" />}
          title="No external owners yet"
          description="Once an owner registers an account, promote them to the Owner role under Staff & Roles."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {owners.map((o) => {
            const bikeCount = (bikes ?? []).filter((b) => b.owner_id === o.id).length;
            const pendingPay = (payouts ?? []).filter((p) => p.owner_id === o.id && p.payout_status === "pending").reduce((s, p) => s + Number(p.owner_amount), 0);
            const ag = (agreements ?? []).find((a) => a.owner_id === o.id);
            return (
              <Link key={o.id} href={`/admin/owners/${o.id}`} className="group">
                <Card className="space-y-3 p-5 transition-all hover:-translate-y-0.5 hover:shadow-lift">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{o.full_name || o.email}</p>
                      <p className="truncate text-xs text-muted-foreground">{o.email}</p>
                      <p className="text-xs text-muted-foreground">{o.phone ?? "No phone"}</p>
                    </div>
                    <Badge tone={o.is_active ? "green" : "grey"}>{o.is_active ? "Active" : "Inactive"}</Badge>
                  </div>
                  <dl className="space-y-1.5 border-t border-border pt-3 text-xs">
                    <div className="flex justify-between"><dt className="text-muted-foreground">Motorcycles</dt><dd className="font-semibold">{bikeCount}</dd></div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Commission</dt>
                      <dd className="font-semibold">{ag ? (ag.commission_type === "percentage" ? `${ag.commission_value}%` : formatIDR(ag.commission_value)) : "Default"}</dd>
                    </div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Pending payout</dt><dd className="font-semibold tabular-nums">{formatIDR(pendingPay)}</dd></div>
                  </dl>
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
                    Manage owner <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
