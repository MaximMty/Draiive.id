import { createBrowserClient } from "@supabase/ssr";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";

/** Browser client – anon key only. All access is constrained by RLS. */
export function createClient() {
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
