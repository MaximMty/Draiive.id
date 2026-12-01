"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/auth";
import { safeMessage } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions/types";

const transitionSchema = z.object({
  booking_id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "cancelled", "active", "completed"]),
  notes: z.string().trim().max(500).optional(),
});

/** Staff/admin booking transitions. The DB function re-checks permission and the state machine. */
export async function transitionBooking(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "bookings");
  if (!auth.ok) return auth;
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const { booking_id, status, notes } = parsed.data;
  if ((status === "rejected" || status === "cancelled") && !notes) return { ok: false, error: "A reason is required." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("transition_booking", { p_booking: booking_id, p_new: status, p_notes: notes ?? null });
  if (error) {
    return { ok: false, error: error.code === "23P01" ? "Those dates are no longer free — another reservation overlaps." : safeMessage(error) };
  }
  revalidatePath("/admin/bookings"); revalidatePath(`/admin/bookings/${booking_id}`); revalidatePath("/admin/dashboard"); revalidatePath("/my-bookings");
  return { ok: true, message: `Booking ${status}` };
}

/** Customer withdraws their own pending/approved booking. */
export async function cancelOwnBooking(bookingId: string, reason: string): Promise<ActionResult> {
  const auth = await assertRole(["customer", "owner", "staff", "admin"]);
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(bookingId).success) return { ok: false, error: "Invalid booking." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("transition_booking", { p_booking: bookingId, p_new: "cancelled", p_notes: reason.trim() || "Cancelled by customer" });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/my-bookings"); revalidatePath(`/my-bookings/${bookingId}`);
  return { ok: true, message: "Booking cancelled" };
}

const paymentSchema = z.object({
  booking_id: z.string().uuid(),
  amount: z.coerce.number().positive("Enter an amount greater than zero").max(1_000_000_000),
  method: z.enum(["cash", "bank_transfer"]),
  reference: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(300).optional(),
});

export async function recordPayment(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "payments");
  if (!auth.ok) return auth;
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_manual_payment", {
    p_booking: v.booking_id, p_amount: v.amount, p_method: v.method, p_reference: v.reference ?? null, p_notes: v.notes ?? null,
  });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath(`/admin/bookings/${v.booking_id}`); revalidatePath("/admin/bookings"); revalidatePath("/admin/dashboard");
  return { ok: true, message: "Payment recorded and audited" };
}

export async function saveAdminNotes(bookingId: string, notes: string): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "bookings");
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(bookingId).success) return { ok: false, error: "Invalid booking." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_booking_admin_notes", { p_booking: bookingId, p_notes: notes.slice(0, 2000) });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath(`/admin/bookings/${bookingId}`);
  return { ok: true, message: "Notes saved" };
}
