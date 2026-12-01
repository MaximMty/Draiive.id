"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/auth";
import { motorcycleSchema } from "@/lib/validation/schemas";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/storage";
import { safeMessage } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions/types";

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) { const k = String(i.path[0]); if (!out[k]) out[k] = i.message; }
  return out;
}

function toRow(v: ReturnType<typeof motorcycleSchema.parse>) {
  return {
    ownership_type: v.ownership_type,
    owner_id: v.ownership_type === "external" ? v.owner_id : null,
    brand: v.brand, model: v.model, year: v.year,
    plate_number: v.plate_number.toUpperCase(),
    category: v.category, engine_capacity: v.engine_capacity, transmission: v.transmission,
    color: v.color || null, mileage: v.mileage, description: v.description || null,
    features: v.features.split(",").map((f) => f.trim()).filter(Boolean),
    daily_price: v.daily_price, weekly_price: v.weekly_price, monthly_price: v.monthly_price,
    deposit_amount: v.deposit_amount, is_published: v.is_published,
  };
}

function dbError(error: { code?: string; message: string }): string {
  if (error.code === "23505") return "A motorcycle with this plate number is already registered.";
  if (error.code === "42501") return "You don't have permission to do that.";
  return safeMessage(error, "We couldn't save the motorcycle. Please check the details and try again.");
}

export async function createMotorcycle(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await assertRole(["admin", "staff"], "fleet_register");
  if (!auth.ok) return auth;
  const parsed = motorcycleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("motorcycles")
    .insert({ ...toRow(parsed.data), created_by: auth.profile.id })
    .select("id").single();
  if (error) return { ok: false, error: dbError(error) };
  revalidatePath("/admin/fleet");
  revalidatePath("/bikes");
  return { ok: true, data: { id: data.id }, message: "Motorcycle registered" };
}

export async function updateMotorcycle(id: string, input: unknown): Promise<ActionResult> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return auth;
  const parsed = motorcycleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error, data } = await supabase.from("motorcycles").update(toRow(parsed.data)).eq("id", id).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "Motorcycle not found or you can't edit it." };
  revalidatePath("/admin/fleet"); revalidatePath(`/admin/fleet/${id}`); revalidatePath("/bikes"); revalidatePath(`/bikes/${id}`);
  return { ok: true, message: "Changes saved" };
}

export async function setMotorcycleFlag(id: string, flag: "maintenance" | "active", value: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  if (flag === "maintenance") {
    const auth = await assertRole(["admin", "staff"], "maintenance");
    if (!auth.ok) return auth;
    const { error } = await supabase.rpc("set_motorcycle_maintenance", { p_moto: id, p_on: value });
    if (error) return { ok: false, error: dbError(error) };
  } else {
    const auth = await assertRole(["admin"]);
    if (!auth.ok) return auth;
    const { error } = await supabase.from("motorcycles").update({ is_active: value }).eq("id", id);
    if (error) return { ok: false, error: dbError(error) };
  }
  revalidatePath("/admin/fleet"); revalidatePath(`/admin/fleet/${id}`); revalidatePath("/bikes");
  return { ok: true, message: "Status updated" };
}

/** Verify file signature (magic bytes) so a renamed file can't masquerade as an image. */
function sniffImage(buf: Uint8Array): "jpg" | "png" | "webp" | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "webp";
  return null;
}

export async function uploadMotorcycleImages(motorcycleId: string, formData: FormData): Promise<ActionResult<{ uploaded: number }>> {
  const auth = await assertRole(["admin", "staff"], "fleet_register");
  if (!auth.ok) return auth;
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { ok: false, error: "Choose at least one photo." };
  if (files.length > 10) return { ok: false, error: "Upload up to 10 photos at a time." };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("motorcycle_images").select("id, sort_order").eq("motorcycle_id", motorcycleId);
  let order = Math.max(-1, ...(existing ?? []).map((e) => e.sort_order)) + 1;
  let hasPrimary = (existing?.length ?? 0) > 0;
  let uploaded = 0;

  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return { ok: false, error: `${file.name}: only JPG, PNG or WebP images are allowed.` };
    if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: `${file.name}: images must be under 5 MB.` };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = sniffImage(bytes);
    if (!ext) return { ok: false, error: `${file.name}: this doesn't look like a valid image.` };

    const path = `${motorcycleId}/${randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("motorcycle-images").upload(path, bytes, {
      contentType: file.type, cacheControl: "31536000", upsert: false,
    });
    if (upErr) return { ok: false, error: "Upload failed. Check storage permissions and try again." };

    const { error: rowErr } = await supabase.from("motorcycle_images").insert({
      motorcycle_id: motorcycleId, storage_path: path, sort_order: order++, is_primary: !hasPrimary,
    });
    if (rowErr) {
      await supabase.storage.from("motorcycle-images").remove([path]);
      return { ok: false, error: "Couldn't record the uploaded photo." };
    }
    hasPrimary = true;
    uploaded++;
  }
  revalidatePath(`/admin/fleet/${motorcycleId}`); revalidatePath("/bikes"); revalidatePath(`/bikes/${motorcycleId}`);
  return { ok: true, data: { uploaded }, message: `${uploaded} photo${uploaded === 1 ? "" : "s"} uploaded` };
}

export async function setPrimaryImage(motorcycleId: string, imageId: string): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "fleet_register");
  if (!auth.ok) return auth;
  const supabase = await createClient();
  const r1 = await supabase.from("motorcycle_images").update({ is_primary: false }).eq("motorcycle_id", motorcycleId).eq("is_primary", true);
  if (r1.error) return { ok: false, error: "Couldn't update the cover photo." };
  const r2 = await supabase.from("motorcycle_images").update({ is_primary: true }).eq("id", imageId).eq("motorcycle_id", motorcycleId);
  if (r2.error) return { ok: false, error: "Couldn't update the cover photo." };
  revalidatePath(`/admin/fleet/${motorcycleId}`); revalidatePath("/bikes");
  return { ok: true, message: "Cover photo updated" };
}

export async function deleteMotorcycleImage(motorcycleId: string, imageId: string): Promise<ActionResult> {
  const auth = await assertRole(["admin", "staff"], "fleet_register");
  if (!auth.ok) return auth;
  const supabase = await createClient();
  const { data: img } = await supabase.from("motorcycle_images").select("storage_path, is_primary").eq("id", imageId).eq("motorcycle_id", motorcycleId).maybeSingle();
  if (!img) return { ok: false, error: "Photo not found." };
  const { error } = await supabase.from("motorcycle_images").delete().eq("id", imageId);
  if (error) return { ok: false, error: "Couldn't delete the photo." };
  await supabase.storage.from("motorcycle-images").remove([img.storage_path]);
  if (img.is_primary) {
    const { data: next } = await supabase.from("motorcycle_images").select("id").eq("motorcycle_id", motorcycleId).order("sort_order").limit(1).maybeSingle();
    if (next) await supabase.from("motorcycle_images").update({ is_primary: true }).eq("id", next.id);
  }
  revalidatePath(`/admin/fleet/${motorcycleId}`); revalidatePath("/bikes");
  return { ok: true, message: "Photo removed" };
}
