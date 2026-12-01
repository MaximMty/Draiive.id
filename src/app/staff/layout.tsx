import { Bike, CalendarCheck, ClipboardCheck, LayoutDashboard, MessageSquareWarning, Wrench } from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";
import type { StaffPermission } from "@/types/db";

const ALL_STAFF_NAV: (NavItem & { perm?: StaffPermission })[] = [
  { href: "/staff/dashboard", label: "Dashboard", icon: <LayoutDashboard /> },
  { href: "/staff/bookings", label: "Bookings", icon: <CalendarCheck />, perm: "bookings" },
  { href: "/staff/fleet", label: "Fleet", icon: <Bike /> },
  { href: "/staff/maintenance", label: "Maintenance", icon: <Wrench />, perm: "maintenance" },
  { href: "/staff/complaints", label: "Complaints", icon: <MessageSquareWarning />, perm: "complaints" },
  { href: "/staff/inspections", label: "Inspections", icon: <ClipboardCheck />, perm: "inspections" },
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["staff", "admin"]);
  const nav = ALL_STAFF_NAV.filter(
    (item) => !item.perm || profile.role === "admin" || profile.staff_permissions.includes(item.perm),
  );
  return <DashboardShell profile={profile} nav={nav} area="Operations">{children}</DashboardShell>;
}
