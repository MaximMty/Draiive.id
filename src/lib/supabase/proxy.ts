import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/env";

const PROTECTED: { prefix: string; roles: string[] }[] = [
  { prefix: "/admin", roles: ["admin"] },
  { prefix: "/staff", roles: ["staff", "admin"] },
  { prefix: "/owner", roles: ["owner", "admin"] },
  { prefix: "/my-bookings", roles: ["customer", "owner", "staff", "admin"] },
  { prefix: "/my-profile", roles: ["customer", "owner", "staff", "admin"] },
  { prefix: "/my-reports", roles: ["customer", "owner", "staff", "admin"] },
];

export function homeForRole(role: string | null | undefined) {
  switch (role) {
    case "admin": return "/admin/dashboard";
    case "staff": return "/staff/dashboard";
    case "owner": return "/owner/dashboard";
    default: return "/my-bookings";
  }
}

/**
 * Refreshes the Supabase session cookie and performs a first-line route gate.
 * This is a convenience layer only: every page/action re-validates on the server
 * and the database enforces RLS regardless of what happens here.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() validates the JWT with Supabase Auth (never trust getSession() on the server).
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const rule = PROTECTED.find((p) => path === p.prefix || path.startsWith(p.prefix + "/"));

  if (rule && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }

  if (rule && user) {
    const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
    const role = profile?.is_active === false ? null : (profile?.role as string | undefined);
    if (!role || !rule.roles.includes(role)) {
      const url = request.nextUrl.clone();
      url.pathname = role ? homeForRole(role) : "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  if (user && (path === "/login" || path === "/register")) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    const url = request.nextUrl.clone();
    url.pathname = homeForRole(profile?.role);
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
