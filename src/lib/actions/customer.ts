"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/auth";
import { ALLOWED_DOC_TYPES, ALLOWED_IMAGE_TYPES, MAX_DOC_BYTES, MAX_IMAGE_BYTES, sniffFile } from "@/lib/storage";
import { safeMessage } from "@/lib/utils";
import { COMPLAINT_CATEGORIES } from "@/types/db";
import type { ActionResult } from "@/lib/actions/types";

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{8,18}$/, "Enter a valid phone / WhatsApp number"),
});

export async function updateOwnProfile(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["customer", "owner", "staff", "admin"]);
  if (!auth.ok) return auth;
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.full_name, phone: parsed.data.phone })
    .eq("id", auth.profile.id);
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath("/my-profile");
  revalidatePath("/owner/profile");
  return { ok: true, message: "Profile updated" };
}

export async function uploadBookingDocument(bookingId: string, formData: FormData): Promise<ActionResult> {
  const auth = await assertRole(["customer", "owner", "staff", "admin"]);
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(bookingId).success) return { ok: false, error: "Invalid booking." };

  const label = String(formData.get("label") ?? "id_document").slice(0, 60);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Select a file to upload." };
  if (!ALLOWED_DOC_TYPES.includes(file.type)) return { ok: false, error: "Only JPG, PNG, WebP or PDF files are accepted." };
  if (file.size > MAX_DOC_BYTES) return { ok: false, error: "File must be under 10 MB." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniff = sniffFile(bytes);
  if (!sniff) return { ok: false, error: "File content does not match a valid image or PDF." };

  const supabase = await createClient();
  // Confirm booking belongs to caller via RLS
  const { data: bk } = await supabase.from("bookings").select("id").eq("id", bookingId).eq("customer_id", auth.profile.id).maybeSingle();
  if (!bk) return { ok: false, error: "Booking not found." };

  const path = `${auth.profile.id}/${bookingId}/${randomUUID()}.${sniff.ext}`;
  const { error: upErr } = await supabase.storage.from("booking-documents").upload(path, bytes, {
    contentType: sniff.mime, upsert: false,
  });
  if (upErr) return { ok: false, error: "Upload failed. Please try again." };

  const { error: rowErr } = await supabase.from("attachments").insert({
    related_type: "booking",
    related_id: bookingId,
    bucket: "booking-documents",
    file_url: path,
    file_type: sniff.mime,
    label,
    owner_visible: false,
    uploaded_by: auth.profile.id,
  });
  if (rowErr) {
    await supabase.storage.from("booking-documents").remove([path]);
    return { ok: false, error: safeMessage(rowErr) };
  }
  revalidatePath(`/my-bookings/${bookingId}`);
  return { ok: true, message: "Document uploaded" };
}

export async function submitBankTransferProof(bookingId: string, formData: FormData): Promise<ActionResult> {
  const auth = await assertRole(["customer", "owner", "staff", "admin"]);
  if (!auth.ok) return auth;
  if (!z.string().uuid().safeParse(bookingId).success) return { ok: false, error: "Invalid booking." };

  const amount = Number(formData.get("amount"));
  const reference = String(formData.get("reference") ?? "").trim().slice(0, 100);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter a valid transfer amount." };

  let proofPath: string | null = null;
  const file = formData.get("proof");
  const supabase = await createClient();

  if (file instanceof File && file.size > 0) {
    if (!ALLOWED_DOC_TYPES.includes(file.type)) return { ok: false, error: "Proof must be JPG, PNG, WebP or PDF." };
    if (file.size > MAX_DOC_BYTES) return { ok: false, error: "Proof file must be under 10 MB." };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniff = sniffFile(bytes);
    if (!sniff) return { ok: false, error: "Invalid file content." };
    proofPath = `${auth.profile.id}/proof-${randomUUID()}.${sniff.ext}`;
    const { error: upErr } = await supabase.storage.from("booking-documents").upload(proofPath, bytes, {
      contentType: sniff.mime, upsert: false,
    });
    if (upErr) return { ok: false, error: "Failed to upload payment proof." };
  }

  const { error } = await supabase.rpc("submit_payment_proof", {
    p_booking: bookingId,
    p_amount: amount,
    p_reference: reference || null,
    p_proof_path: proofPath,
  });
  if (error) {
    if (proofPath) await supabase.storage.from("booking-documents").remove([proofPath]);
    return { ok: false, error: safeMessage(error) };
  }
  revalidatePath(`/my-bookings/${bookingId}`);
  revalidatePath("/admin/payments");
  return { ok: true, message: "Payment proof submitted for review" };
}

export async function requestBookingExtension(input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["customer", "owner", "staff", "admin"]);
  if (!auth.ok) return auth;
  const schema = z.object({
    booking_id: z.string().uuid(),
    new_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a new return date"),
    notes: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_booking_extension", {
    p_booking: parsed.data.booking_id,
    p_new_end: parsed.data.new_end_date,
    p_notes: parsed.data.notes ?? null,
  });
  if (error) return { ok: false, error: safeMessage(error) };
  revalidatePath(`/my-bookings/${parsed.data.booking_id}`);
  revalidatePath(`/admin/bookings/${parsed.data.booking_id}`);
  return { ok: true, message: "Extension request sent to our team" };
}

export async function submitCustomerComplaint(formData: FormData): Promise<ActionResult> {
  const auth = await assertRole(["customer", "owner", "staff", "admin"]);
  if (!auth.ok) return auth;

  const schema = z.object({
    booking_id: z.string().uuid("Select a booking"),
    category: z.enum(COMPLAINT_CATEGORIES as [string, ...string[]]),
    description: z.string().trim().min(10, "Please describe the issue in at least 10 characters").max(4000),
  });
  const parsed = schema.safeParse({
    booking_id: String(formData.get("booking_id") ?? ""),
    category: String(formData.get("category") ?? "other"),
    description: String(formData.get("description") ?? ""),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: bk } = await supabase
    .from("bookings")
    .select("id, motorcycle_id")
    .eq("id", parsed.data.booking_id)
    .eq("customer_id", auth.profile.id)
    .maybeSingle();
  if (!bk) return { ok: false, error: "Booking not found." };

  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 5) return { ok: false, error: "Upload up to 5 photos." };
  for (const f of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(f.type)) return { ok: false, error: `${f.name}: only JPG, PNG or WebP images allowed.` };
    if (f.size > MAX_IMAGE_BYTES) return { ok: false, error: `${f.name}: must be under 5 MB.` };
  }

  const { data: created, error } = await supabase
    .from("complaints")
    .insert({
      motorcycle_id: bk.motorcycle_id,
      booking_id: bk.id,
      customer_id: auth.profile.id,
      category: parsed.data.category,
      description: parsed.data.description,
    })
    .select("id")
    .single();
  if (error || !created) return { ok: false, error: safeMessage(error, "Could not submit your report.") };

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniff = sniffFile(bytes);
    if (!sniff) continue;
    const path = `${auth.profile.id}/${created.id}/${randomUUID()}.${sniff.ext}`;
    const { error: upErr } = await supabase.storage.from("complaint-attachments").upload(path, bytes, {
      contentType: sniff.mime, upsert: false,
    });
    if (!upErr) {
      await supabase.from("attachments").insert({
        related_type: "complaint",
        related_id: created.id,
        bucket: "complaint-attachments",
        file_url: path,
        file_type: sniff.mime,
        label: "complaint_photo",
        owner_visible: false,
        uploaded_by: auth.profile.id,
      });
    }
  }

  revalidatePath("/my-reports");
  revalidatePath("/admin/complaints");
  return { ok: true, message: "Report submitted — our team has been notified" };
}
