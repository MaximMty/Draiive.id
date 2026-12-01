import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

function resolveAdminKey() {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!key || key.includes("•") || key.includes("paste-your-") || key.includes("your-supabase-")) {
    return "";
  }
  return key;
}

export function hasAdminKey() {
  return Boolean(resolveAdminKey());
}

/**
 * Service-role / secret-key client. BYPASSES RLS. Import only from server actions / route handlers
 * AFTER you have verified the caller's role (see requireRole in lib/auth.ts).
 * The `server-only` import makes the build fail if this is ever pulled into client code.
 */
export function createAdminClient() {
  const key = resolveAdminKey();
  if (!key) throw new Error("SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is not configured");
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
