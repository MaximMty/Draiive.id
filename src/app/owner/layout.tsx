import { Bell, Bike, CircleDollarSign, LayoutDashboard, MessageSquareWarning, UserRound, Wrench } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/owner/dashboard", label: "Overview", icon: <LayoutDashboard /> },
  { href: "/owner/fleet", label: "My Fleet", icon: <Bike /> },
  { href: "/owner/maintenance", label: "Maintenance", icon: <Wrench /> },
  { href: "/owner/complaints", label: "Complaints", icon: <MessageSquareWarning /> },
  { href: "/owner/earnings", label: "Earnings", icon: <CircleDollarSign /> },
  { href: "/owner/notifications", label: "Notifications", icon: <Bell /> },
  { href: "/owner/profile", label: "Profile", icon: <UserRound /> },
];

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["owner", "admin"]);
  return <DashboardShell profile={profile} nav={NAV} area="Owner Portal">{children}</DashboardShell>;
}
