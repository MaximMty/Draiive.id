import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";

/**
 * Serves a short-lived signed URL for a private attachment ONLY after RLS
 * confirms the authenticated caller is permitted to read the attachment row.
 * This allows owners to view `owner_visible = true` photos on their own bikes
 * without granting owners direct access to private storage buckets.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid file id" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // RLS enforces ownership, staff permission, or owner_visible on caller's bike.
  const { data: att } = await supabase
    .from("attachments")
    .select("bucket, file_url")
    .eq("id", id)
    .maybeSingle();

  if (!att) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Prefer service-role signer (needed for owners who lack direct bucket SELECT policies),
  // fall back to user client when service role isn't configured in dev.
  const signer = hasAdminKey() ? createAdminClient() : supabase;
  const { data: signed, error } = await signer.storage.from(att.bucket).createSignedUrl(att.file_url, 60);
  if (error || !signed?.signedUrl) {
    return NextResponse.json({ error: "Could not sign file URL" }, { status: 500 });
  }

  return NextResponse.redirect(signed.signedUrl, {
    status: 302,
    headers: { "Cache-Control": "private, no-store" },
  });
}
