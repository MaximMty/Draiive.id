import type { Metadata } from "next";
import Link from "next/link";
import { Bike, CalendarCheck, ClipboardCheck, MessageSquareWarning, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Operations dashboard" };

export default async function StaffDashboardPage() {
  const profile = await requireRole(["staff", "admin"]);
  const supabase = await createClient();
  const has = (p: string) => profile.role === "admin" || profile.staff_permissions.includes(p as never);

  const [bikesCount, pendingBookings, openComplaints, maintenanceBikes] = await Promise.all([
    supabase.from("motorcycles").select("id", { count: "exact", head: true }).neq("status", "inactive"),
    has("bookings")
      ? supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: null }),
    has("complaints")
      ? supabase.from("complaints").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"])
      : Promise.resolve({ count: null }),
    supabase.from("motorcycles").select("id", { count: "exact", head: true }).eq("status", "maintenance"),
  ]);

  return (
    <>
      <PageHeader
        title="Operations dashboard"
        description="Your daily operational overview based on your assigned permissions."
      />

      <div className="mb-6 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-muted-foreground">Assigned permissions:</span>
        {profile.role === "admin" ? (
          <Badge tone="brand">Full admin access</Badge>
        ) : profile.staff_permissions.length ? (
          profile.staff_permissions.map((p) => <Badge key={p} tone="blue">{titleCase(p)}</Badge>)
        ) : (
          <Badge>Read-only fleet view</Badge>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Active fleet" value={bikesCount.count ?? 0} icon={<Bike />} />
        <StatCard label="In maintenance" value={maintenanceBikes.count ?? 0} icon={<Wrench />} tone={maintenanceBikes.count ? "warn" : "default"} />
        {has("bookings") && <StatCard label="Pending bookings" value={pendingBookings.count ?? 0} icon={<CalendarCheck />} tone={pendingBookings.count ? "brand" : "default"} />}
        {has("complaints") && <StatCard label="Open complaints" value={openComplaints.count ?? 0} icon={<MessageSquareWarning />} tone={openComplaints.count ? "warn" : "default"} />}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {has("bookings") && (
          <Link href="/staff/bookings"><Card className="p-5 transition-shadow hover:shadow-lift"><CalendarCheck className="mb-3 size-5 text-brand-500" /><h2 className="font-semibold">Manage bookings</h2><p className="mt-1 text-sm text-muted-foreground">Approve requests, hand over bikes and complete returns.</p></Card></Link>
        )}
        <Link href="/staff/fleet"><Card className="p-5 transition-shadow hover:shadow-lift"><Bike className="mb-3 size-5 text-brand-500" /><h2 className="font-semibold">Fleet status</h2><p className="mt-1 text-sm text-muted-foreground">Inspect live availability and register bikes if authorized.</p></Card></Link>
        {has("maintenance") && (
          <Link href="/staff/maintenance"><Card className="p-5 transition-shadow hover:shadow-lift"><Wrench className="mb-3 size-5 text-brand-500" /><h2 className="font-semibold">Maintenance logs</h2><p className="mt-1 text-sm text-muted-foreground">Record oil changes, repairs and next service intervals.</p></Card></Link>
        )}
        {has("complaints") && (
          <Link href="/staff/complaints"><Card className="p-5 transition-shadow hover:shadow-lift"><MessageSquareWarning className="mb-3 size-5 text-brand-500" /><h2 className="font-semibold">Handle complaints</h2><p className="mt-1 text-sm text-muted-foreground">Triage rider issues and document resolutions.</p></Card></Link>
        )}
        {has("inspections") && (
          <Link href="/staff/inspections"><Card className="p-5 transition-shadow hover:shadow-lift"><ClipboardCheck className="mb-3 size-5 text-brand-500" /><h2 className="font-semibold">Inspections</h2><p className="mt-1 text-sm text-muted-foreground">Log before- and after-rental condition checks with photos.</p></Card></Link>
        )}
      </div>
    </>
  );
}
