import {
  BarChart3, Bike, CalendarCheck, ClipboardCheck, CreditCard, LayoutDashboard,
  MessageSquareWarning, Settings, ShieldCheck, UserCheck, Users, Wrench,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin/dashboard", label: "Dashboard", icon: <LayoutDashboard /> },
  { href: "/admin/bookings", label: "Bookings", icon: <CalendarCheck /> },
  { href: "/admin/fleet", label: "Fleet", icon: <Bike /> },
  { href: "/admin/maintenance", label: "Maintenance", icon: <Wrench /> },
  { href: "/admin/complaints", label: "Complaints", icon: <MessageSquareWarning /> },
  { href: "/admin/inspections", label: "Inspections", icon: <ClipboardCheck /> },
  { href: "/admin/payments", label: "Payments", icon: <CreditCard /> },
  { href: "/admin/owners", label: "Owners", icon: <UserCheck /> },
  { href: "/admin/customers", label: "Customers", icon: <Users /> },
  { href: "/admin/reports", label: "Reports", icon: <BarChart3 /> },
  { href: "/admin/staff", label: "Staff & Roles", icon: <ShieldCheck /> },
  { href: "/admin/settings", label: "Settings", icon: <Settings /> },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["admin"]);
  return <DashboardShell profile={profile} nav={NAV} area="Administration">{children}</DashboardShell>;
}
