"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { homeForRole } from "@/lib/auth";
import { loginSchema, registerSchema } from "@/lib/validation/schemas";
import type { ActionResult } from "@/lib/actions/types";

const NOT_CONFIGURED: ActionResult = { ok: false, error: "The platform is not connected to Supabase yet. See the README setup steps." };

function safeNext(next: string | undefined) {
  // Only allow same-site relative paths (prevents open redirects).
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : null;
}

export async function loginAction(input: unknown, next?: string): Promise<ActionResult> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: "Incorrect email or password." };

  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user!.id).maybeSingle();
  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { ok: false, error: "This account is not active. Please contact Draiive support." };
  }
  redirect(safeNext(next) ?? homeForRole(profile.role));
}

export async function registerAction(input: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured) return NOT_CONFIGURED;
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // Metadata is only used for display name/phone; the DB trigger always assigns role = customer.
      data: { full_name: parsed.data.full_name, phone: parsed.data.phone },
      emailRedirectTo: `${siteUrl}/login`,
    },
  });
  if (error) {
    return { ok: false, error: /registered|exists/i.test(error.message) ? "An account with this email already exists." : "We couldn't create your account. Please try again." };
  }
  if (!data.session) {
    return { ok: true, message: "Check your email to confirm your account, then sign in." };
  }
  redirect("/my-bookings");
}

export async function logoutAction() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}
