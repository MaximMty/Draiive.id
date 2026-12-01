"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { assertRole } from "@/lib/auth";
import { ALLOWED_DOC_TYPES, ALLOWED_IMAGE_TYPES, MAX_DOC_BYTES, MAX_IMAGE_BYTES, sniffFile } from "@/lib/storage";
import { safeMessage } from "@/lib/utils";
import { COMPLAINT_SEVERITIES, COMPLAINT_STATUSES, INSPECTION_TYPES, SERVICE_TYPES, STAFF_PERMISSIONS } from "@/types/db";
import type { ActionResult } from "@/lib/actions/types";

export async function createServiceRecord(formData: FormData): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "maintenance");
  if (!auth.ok) return auth;

  const schema = z.object({
    motorcycle_id: z.string().uuid("Select a motorcycle"),
    service_type: z.enum(SERVICE_TYPES as [string, ...string[]]),
    description: z.string().trim().max(2000).optional(),
    service_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter service date"),
    mileage: z.string().trim().transform((v) => (v === "" ? null : Number(v))).refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Invalid mileage"),
    cost: z.string().trim().transform((v) => (v === "" ? 0 : Number(v))).refine((v) => Number.isFinite(v) && v >= 0, "Invalid cost"),
    service_provider: z.string().trim().max(120).optional(),
    next_service_date: z.string().trim().transform((v) => (v === "" ? null : v)).refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid next date"),
    next_service_mileage: z.string().trim().transform((v) => (v === "" ? null : Number(v))).refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Invalid next mileage"),
    complaint_id: z.string().trim().transform((v) => (v === "" ? null : v)).refine((v) => v === null || z.string().uuid().safeParse(v).success, "Invalid complaint"),
    owner_visible: z.boolean(),
  });

  const parsed = schema.safeParse({
    motorcycle_id: String(formData.get("motorcycle_id") ?? ""),
    service_type: String(formData.get("service_type") ?? "oil_change"),
    description: String(formData.get("description") ?? ""),
    service_date: String(formData.get("service_date") ?? ""),
    mileage: String(formData.get("mileage") ?? ""),
    cost: String(formData.get("cost") ?? "0"),
    service_provider: String(formData.get("service_provider") ?? ""),
    next_service_date: String(formData.get("next_service_date") ?? ""),
    next_service_mileage: String(formData.get("next_service_mileage") ?? ""),
    complaint_id: String(formData.get("complaint_id") ?? ""),
    owner_visible: formData.get("owner_visible") === "on",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 5) return { ok: false, error: "Upload up to 5 files." };
  for (const f of files) {
    if (!ALLOWED_DOC_TYPES.includes(f.type)) return { ok: false, error: `${f.name}: only JPG, PNG, WebP or PDF allowed.` };
    if (f.size > MAX_DOC_BYTES) return { ok: false, error: `${f.name}: must be under 10 MB.` };
  }

  const supabase = await createClient();
  const { data: rec, error } = await supabase
    .from("service_records")
    .insert({
      motorcycle_id: v.motorcycle_id,
      service_type: v.service_type,
      description: v.description || null,
      service_date: v.service_date,
      mileage: v.mileage,
      cost: v.cost,
      service_provider: v.service_provider || null,
      next_service_date: v.next_service_date,
      next_service_mileage: v.next_service_mileage,
      complaint_id: v.complaint_id,
      created_by: auth.profile.id,
    })
    .select("id")
    .single();
  if (error || !rec) return { ok: false, error: safeMessage(error, "Could not save service record.") };

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniff = sniffFile(bytes);
    if (!sniff) continue;
    const path = `${v.motorcycle_id}/${rec.id}/${randomUUID()}.${sniff.ext}`;
    const { error: upErr } = await supabase.storage.from("service-records").upload(path, bytes, {
      contentType: sniff.mime, upsert: false,
    });
    if (!upErr) {
      await supabase.from("attachments").insert({
        related_type: "service_record",
        related_id: rec.id,
        bucket: "service-records",
        file_url: path,
        file_type: sniff.mime,
        label: "service_receipt",
        owner_visible: v.owner_visible,
        uploaded_by: auth.profile.id,
      });
    }
  }

  revalidatePath("/admin/maintenance");
  revalidatePath("/staff/maintenance");
  revalidatePath(`/admin/fleet/${v.motorcycle_id}`);
  revalidatePath("/owner/maintenance");
  return { ok: true, message: "Maintenance record logged" };
}

export async function updateComplaintAction(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "complaints");
  if (!auth.ok) return auth;
  const schema = z.object({
    id: z.string().uuid(),
    severity: z.enum(COMPLAINT_SEVERITIES as [string, ...string[]]),
    status: z.enum(COMPLAINT_STATUSES as [string, ...string[]]),
    resolution_notes: z.string().trim().max(2000).optional(),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase
    .from("complaints")
    .update({
      severity: parsed.data.severity,
      status: parsed.data.status,
      resolution_notes: parsed.data.resolution_notes || null,
      assigned_to: auth.profile.id,
    })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, error: safeMessage(error) };

  revalidatePath("/admin/complaints");
  revalidatePath("/staff/complaints");
  revalidatePath("/owner/complaints");
  revalidatePath("/my-reports");
  return { ok: true, message: "Complaint updated" };
}

export async function createInspection(formData: FormData): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "inspections");
  if (!auth.ok) return auth;

  const schema = z.object({
    motorcycle_id: z.string().uuid("Select a motorcycle"),
    booking_id: z.string().trim().transform((v) => (v === "" ? null : v)).refine((v) => v === null || z.string().uuid().safeParse(v).success, "Invalid booking"),
    inspection_type: z.enum(INSPECTION_TYPES as [string, ...string[]]),
    mileage: z.string().trim().transform((v) => (v === "" ? null : Number(v))).refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Invalid mileage"),
    fuel_level: z.string().trim().transform((v) => (v === "" ? null : Number(v))).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100), "Fuel must be 0–100%"),
    condition_notes: z.string().trim().max(2000).optional(),
    existing_damage: z.string().trim().max(2000).optional(),
    owner_visible: z.boolean(),
  });

  const parsed = schema.safeParse({
    motorcycle_id: String(formData.get("motorcycle_id") ?? ""),
    booking_id: String(formData.get("booking_id") ?? ""),
    inspection_type: String(formData.get("inspection_type") ?? "before_rental"),
    mileage: String(formData.get("mileage") ?? ""),
    fuel_level: String(formData.get("fuel_level") ?? ""),
    condition_notes: String(formData.get("condition_notes") ?? ""),
    existing_damage: String(formData.get("existing_damage") ?? ""),
    owner_visible: formData.get("owner_visible") === "on",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 8) return { ok: false, error: "Upload up to 8 inspection photos." };
  for (const f of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(f.type)) return { ok: false, error: `${f.name}: only JPG, PNG or WebP images allowed.` };
    if (f.size > MAX_IMAGE_BYTES) return { ok: false, error: `${f.name}: must be under 5 MB.` };
  }

  const supabase = await createClient();
  const { data: ins, error } = await supabase
    .from("inspections")
    .insert({
      motorcycle_id: v.motorcycle_id,
      booking_id: v.booking_id,
      inspection_type: v.inspection_type,
      mileage: v.mileage,
      fuel_level: v.fuel_level,
      condition_notes: v.condition_notes || null,
      existing_damage: v.existing_damage || null,
      performed_by: auth.profile.id,
    })
    .select("id")
    .single();
  if (error || !ins) return { ok: false, error: safeMessage(error, "Could not save inspection.") };

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniff = sniffFile(bytes);
    if (!sniff) continue;
    const path = `${v.motorcycle_id}/${ins.id}/${randomUUID()}.${sniff.ext}`;
    const { error: upErr } = await supabase.storage.from("inspection-photos").upload(path, bytes, {
      contentType: sniff.mime, upsert: false,
    });
    if (!upErr) {
      await supabase.from("attachments").insert({
        related_type: "inspection",
        related_id: ins.id,
        bucket: "inspection-photos",
        file_url: path,
        file_type: sniff.mime,
        label: "inspection_photo",
        owner_visible: v.owner_visible,
        uploaded_by: auth.profile.id,
      });
    }
  }

  revalidatePath("/admin/inspections");
  revalidatePath("/staff/inspections");
  return { ok: true, message: "Inspection recorded" };
}

export async function reviewPaymentAction(paymentId: string, approve: boolean, notes?: string): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "payments");
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(paymentId).success) return { ok: false, error: "Invalid payment." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_payment", { p_payment: paymentId, p_approve: approve, p_notes: notes ?? null });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/admin/payments");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/dashboard");
  return { ok: true, message: approve ? "Payment verified" : "Payment rejected" };
}

export async function recordRefundAction(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const schema = z.object({
    booking_id: z.string().uuid(),
    amount: z.coerce.number().positive("Enter a positive refund amount"),
    method: z.enum(["cash", "bank_transfer"]),
    reason: z.string().trim().min(3, "Give a reason for the refund").max(300),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_refund", {
    p_booking: parsed.data.booking_id,
    p_amount: parsed.data.amount,
    p_method: parsed.data.method,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/admin/payments");
  revalidatePath(`/admin/bookings/${parsed.data.booking_id}`);
  return { ok: true, message: "Refund recorded" };
}

export async function reviewExtensionAction(requestId: string, approve: boolean, notes?: string): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "bookings");
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(requestId).success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_booking_extension", {
    p_request: requestId,
    p_approve: approve,
    p_notes: notes ?? null,
  });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/admin/bookings");
  revalidatePath("/my-bookings");
  return { ok: true, message: approve ? "Extension approved" : "Extension rejected" };
}

export async function createOwnerAgreement(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const schema = z.object({
    owner_id: z.string().uuid(),
    commission_type: z.enum(["percentage", "fixed_per_booking"]),
    commission_value: z.coerce.number().min(0),
    agreement_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    agreement_end: z.string().trim().transform((v) => (v === "" ? null : v)).refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid end date"),
    notes: z.string().trim().max(500).optional(),
  }).refine((v) => v.commission_type !== "percentage" || v.commission_value <= 100, { message: "Percentage must be 0–100" });

  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("owner_agreements").insert({
    owner_id: parsed.data.owner_id,
    commission_type: parsed.data.commission_type,
    commission_value: parsed.data.commission_value,
    agreement_start: parsed.data.agreement_start,
    agreement_end: parsed.data.agreement_end,
    status: "active",
    notes: parsed.data.notes || null,
  });
  if (error) {
    return { ok: false, error: error.code === "23P01" ? "This owner already has an active agreement overlapping these dates." : safeMessage(error) };
  }
  revalidatePath(`/admin/owners/${parsed.data.owner_id}`);
  revalidatePath("/owner/earnings");
  return { ok: true, message: "Commission agreement saved" };
}

export async function endOwnerAgreement(agreementId: string, ownerId: string): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const supabase = await createClient();
  const { error } = await supabase.from("owner_agreements").update({ status: "ended" }).eq("id", agreementId);
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath(`/admin/owners/${ownerId}`);
  return { ok: true, message: "Agreement ended" };
}

export async function markPayoutPaid(payoutId: string, ownerId: string, notes?: string): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const supabase = await createClient();
  const { error } = await supabase
    .from("owner_payouts")
    .update({ payout_status: "paid", paid_at: new Date().toISOString(), notes: notes?.trim() || null })
    .eq("id", payoutId);
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath(`/admin/owners/${ownerId}`);
  revalidatePath("/owner/earnings");
  return { ok: true, message: "Payout marked as paid" };
}

export async function adminUpdateUserAction(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const schema = z.object({
    user_id: z.string().uuid(),
    role: z.enum(["customer", "owner", "staff", "admin"]),
    permissions: z.array(z.enum(STAFF_PERMISSIONS as [string, ...string[]])).default([]),
    is_active: z.boolean(),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_user", {
    p_user: parsed.data.user_id,
    p_role: parsed.data.role,
    p_permissions: parsed.data.permissions,
    p_is_active: parsed.data.is_active,
  });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/admin/staff");
  revalidatePath("/admin/owners");
  revalidatePath("/admin/customers");
  return { ok: true, message: "User updated" };
}

export async function updateAppSettingsAction(input: Record<string, string>): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const supabase = await createClient();

  const numericKeys = [
    "booking.pending_expiry_hours",
    "booking.payment_window_hours",
    "booking.min_upfront_percent",
    "owner.default_commission_percent",
  ];
  for (const key of numericKeys) {
    if (key in input) {
      const n = Number(input[key]);
      if (!Number.isFinite(n) || n < 0 || (key.includes("percent") && n > 100)) {
        return { ok: false, error: `Invalid value for ${key}.` };
      }
      const { error } = await supabase.from("app_settings").update({ value: n }).eq("key", key);
      if (error) return { ok: false, error: safeMessage(error) };
    }
  }
  if ("booking.min_age_requirements" in input) {
    const { error } = await supabase
      .from("app_settings")
      .update({ value: input["booking.min_age_requirements"].trim() })
      .eq("key", "booking.min_age_requirements");
    if (error) return { ok: false, error: safeMessage(error) };
  }
  revalidatePath("/admin/settings");
  return { ok: true, message: "Settings saved" };
}

export async function runScheduledJobsNow(): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  if (!hasAdminKey()) {
    return { ok: false, error: "SUPABASE_SECRET_KEY is required in .env.local to run scheduled jobs." };
  }
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("run_scheduled_jobs");
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/bookings");
  const r = data as { expired_bookings?: number; motorcycles_refreshed?: number } | null;
  return { ok: true, message: `Done: ${r?.expired_bookings ?? 0} bookings expired, ${r?.motorcycles_refreshed ?? 0} bikes refreshed.` };
}

export async function uploadMotorcycleDocument(motorcycleId: string, formData: FormData): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "fleet_register");
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(motorcycleId).success) return { ok: false, error: "Invalid motorcycle." };

  const docType = String(formData.get("document_type") ?? "STNK").trim().slice(0, 60);
  const expiry = String(formData.get("expiry_date") ?? "").trim() || null;
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Select a document file." };
  if (!ALLOWED_DOC_TYPES.includes(file.type)) return { ok: false, error: "Only JPG, PNG, WebP or PDF allowed." };
  if (file.size > MAX_DOC_BYTES) return { ok: false, error: "File must be under 10 MB." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniff = sniffFile(bytes);
  if (!sniff) return { ok: false, error: "Invalid file content." };

  const supabase = await createClient();
  const path = `${motorcycleId}/${randomUUID()}.${sniff.ext}`;
  const { error: upErr } = await supabase.storage.from("motorcycle-documents").upload(path, bytes, {
    contentType: sniff.mime, upsert: false,
  });
  if (upErr) return { ok: false, error: "Upload failed." };

  const { error: rowErr } = await supabase.from("motorcycle_documents").insert({
    motorcycle_id: motorcycleId,
    document_type: docType,
    file_url: path,
    expiry_date: expiry,
  });
  if (rowErr) {
    await supabase.storage.from("motorcycle-documents").remove([path]);
    return { ok: false, error: safeMessage(rowErr) };
  }
  revalidatePath(`/admin/fleet/${motorcycleId}`);
  return { ok: true, message: "Document uploaded" };
}
