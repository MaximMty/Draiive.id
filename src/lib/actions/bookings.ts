"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentProfile } from "@/lib/auth";
import { bookingRequestSchema } from "@/lib/validation/schemas";
import { safeMessage } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions/types";

export async function submitBookingRequest(input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!isSupabaseConfigured) return { ok: false, error: "Booking is unavailable until the database is connected." };
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Please sign in to request a booking." };

  const parsed = bookingRequestSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
    return { ok: false, error: parsed.error.issues[0].message, fieldErrors };
  }
  const v = parsed.data;
  const supabase = await createClient();

  // Keep the customer's contact details current (RLS: users can only update their own row).
  await supabase.from("profiles").update({ full_name: v.full_name, phone: v.phone }).eq("id", profile.id);

  // Atomic, server-side: availability check + price calculation + insert happen in one DB function.
  const { data, error } = await supabase.rpc("create_booking_request", {
    p_motorcycle_id: v.motorcycle_id,
    p_start: v.start_date,
    p_end: v.end_date,
    p_pickup: v.pickup_location,
    p_return: v.return_location,
    p_notes: v.notes ?? null,
  });
  if (error) return { ok: false, error: safeMessage(error, "We couldn't submit your request. Please try again.") };
  return { ok: true, data: { id: data as string }, message: "Booking request submitted" };
}
