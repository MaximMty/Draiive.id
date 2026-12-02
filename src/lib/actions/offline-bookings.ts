"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/auth";
import { safeMessage } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions/types";

const optionalMoney = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined || String(v).trim() === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  })
  .refine((v) => v === null || (!Number.isNaN(v) && v >= 0), "Enter a valid non-negative amount");

const offlineBookingSchema = z
  .object({
    motorcycle_id: z.string().uuid("Select a motorcycle"),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a pickup date"),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a return date"),
    customer_id: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === null || z.string().uuid().safeParse(v).success, "Invalid customer"),
    customer_name: z.string().trim().max(120),
    customer_phone: z.string().trim().max(40).optional(),
    pickup_location: z.string().trim().max(200).optional(),
    return_location: z.string().trim().max(200).optional(),
    custom_subtotal: optionalMoney,
    deposit_amount: optionalMoney,
    paid_offline: z.boolean().default(true),
    payment_method: z.enum(["cash", "bank_transfer"]).default("cash"),
    payment_ref: z.string().trim().max(100).optional(),
    mark_active: z.boolean().default(false),
    notes: z.string().trim().max(1000).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.end_date <= v.start_date) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "Return date must be after pickup date" });
    }
    if (!v.customer_id && v.customer_name.length < 2) {
      ctx.addIssue({ code: "custom", path: ["customer_name"], message: "Enter the renter's name (or pick an existing customer)" });
    }
  });

export async function createOfflineBookingAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await assertRole(["admin", "staff", "owner"]);
  if (!auth.ok) return auth;
  if (auth.profile.role === "staff" && !auth.profile.staff_permissions.includes("bookings")) {
    return { ok: false, error: "Your account doesn't have permission to record bookings." };
  }

  const parsed = offlineBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_offline_booking", {
    p_motorcycle_id: v.motorcycle_id,
    p_start: v.start_date,
    p_end: v.end_date,
    p_customer_name: v.customer_name || null,
    p_customer_phone: v.customer_phone || null,
    p_customer_id: auth.profile.role === "owner" ? null : v.customer_id,
    p_pickup: v.pickup_location || "Offline handover",
    p_return: v.return_location || "Offline return",
    p_custom_subtotal: v.custom_subtotal,
    p_deposit_amount: v.deposit_amount,
    p_paid_offline: v.paid_offline,
    p_payment_method: v.payment_method,
    p_payment_ref: v.payment_ref || null,
    p_mark_active: v.mark_active,
    p_notes: v.notes || null,
  });

  if (error) {
    return {
      ok: false,
      error:
        error.code === "23P01"
          ? "Dates overlap with an existing booking for this motorcycle — double booking prevented."
          : safeMessage(error, "Could not record offline booking."),
    };
  }

  revalidatePath("/admin/bookings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/payments");
  revalidatePath("/staff/bookings");
  revalidatePath("/owner/dashboard");
  revalidatePath("/owner/fleet");
  revalidatePath(`/owner/fleet/${v.motorcycle_id}`);
  revalidatePath("/owner/earnings");
  revalidatePath("/bikes");
  revalidatePath(`/bikes/${v.motorcycle_id}`);

  return {
    ok: true,
    data: { id: data as string },
    message: "Offline booking recorded — dates are now blocked",
  };
}

export async function ownerUpdateOfflineBookingAction(
  bookingId: string,
  status: "active" | "completed" | "cancelled",
  notes?: string,
): Promise<ActionResult> {
  const auth = await assertRole(["owner", "admin"]);
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(bookingId).success) return { ok: false, error: "Invalid booking." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_update_offline_booking", {
    p_booking: bookingId,
    p_new: status,
    p_notes: notes ?? null,
  });
  if (error) return { ok: false, error: safeMessage(error) };

  revalidatePath("/owner/dashboard");
  revalidatePath("/owner/fleet");
  revalidatePath("/owner/earnings");
  revalidatePath("/admin/bookings");
  revalidatePath("/bikes");
  return { ok: true, message: status === "cancelled" ? "Offline booking cancelled — dates released" : `Booking marked ${status}` };
}
