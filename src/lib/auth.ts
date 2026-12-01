import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Profile, StaffPermission, UserRole } from "@/types/db";

export function homeForRole(role: UserRole | null | undefined) {
  switch (role) {
    case "admin": return "/admin/dashboard";
    case "staff": return "/staff/dashboard";
    case "owner": return "/owner/dashboard";
    default: return "/my-bookings";
  }
}

/** Current signed-in profile (validated against Supabase Auth), or null. Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, staff_permissions, avatar_url, is_active, created_at")
    .eq("id", user.id)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  return data as Profile;
});

/** Server-side authorization for pages and actions. Redirects when not allowed. */
export async function requireRole(roles: UserRole[], opts?: { permission?: StaffPermission }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (!roles.includes(profile.role)) redirect(homeForRole(profile.role));
  if (profile.role === "staff" && opts?.permission && !profile.staff_permissions.includes(opts.permission)) {
    redirect("/staff/dashboard");
  }
  return profile;
}

/** For server actions: returns a result instead of redirecting. */
export async function assertRole(roles: UserRole[], permission?: StaffPermission) {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false as const, error: "Please sign in to continue." };
  if (!roles.includes(profile.role)) return { ok: false as const, error: "You are not allowed to do that." };
  if (profile.role === "staff" && permission && !profile.staff_permissions.includes(permission)) {
    return { ok: false as const, error: "Your account doesn't have permission for this action." };
  }
  return { ok: true as const, profile };
}
