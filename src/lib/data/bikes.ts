import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { PublicMotorcycle } from "@/types/db";

export interface BikeFilters {
  brand?: string;
  category?: string;
  transmission?: string;
  minPrice?: number;
  maxPrice?: number;
  minCc?: number;
  maxCc?: number;
  /** "available" => only bikes that can actually be booked (for the dates, if given). */
  availability?: string;
  start?: string;
  end?: string;
  sort?: string;
}

export async function getPublicBikes(f: BikeFilters = {}): Promise<{ bikes: PublicMotorcycle[]; error?: string }> {
  if (!isSupabaseConfigured) return { bikes: [], error: "not_configured" };
  const supabase = await createClient();
  let q = supabase.from("public_motorcycles").select("*");
  if (f.brand) q = q.eq("brand", f.brand);
  if (f.category) q = q.eq("category", f.category);
  if (f.transmission) q = q.eq("transmission", f.transmission);
  if (f.minPrice) q = q.gte("daily_price", f.minPrice);
  if (f.maxPrice) q = q.lte("daily_price", f.maxPrice);
  if (f.minCc) q = q.gte("engine_capacity", f.minCc);
  if (f.maxCc) q = q.lte("engine_capacity", f.maxCc);
  if (f.sort === "price_desc") q = q.order("daily_price", { ascending: false });
  else if (f.sort === "cc_desc") q = q.order("engine_capacity", { ascending: false });
  else q = q.order("daily_price", { ascending: true });

  const { data, error } = await q;
  if (error) return { bikes: [], error: "query_failed" };
  let bikes = (data ?? []) as PublicMotorcycle[];

  if (f.start && f.end && f.end > f.start) {
    // Authoritative per-date availability comes from the database function.
    const checks = await Promise.all(
      bikes.map(async (b) => {
        const { data: ok } = await supabase.rpc("is_motorcycle_available", { p_moto: b.id, p_start: f.start, p_end: f.end });
        return ok === true;
      }),
    );
    bikes = bikes.filter((_, i) => checks[i]);
  } else if (f.availability === "available") {
    bikes = bikes.filter((b) => b.status === "available");
  }
  return { bikes };
}

export async function getBikeFilterOptions() {
  if (!isSupabaseConfigured) return { brands: [] as string[], categories: [] as string[] };
  const supabase = await createClient();
  const { data } = await supabase.from("public_motorcycles").select("brand, category");
  const brands = [...new Set((data ?? []).map((d) => d.brand as string))].sort();
  const categories = [...new Set((data ?? []).map((d) => d.category as string))].sort();
  return { brands, categories };
}

export async function getPublicBike(id: string): Promise<PublicMotorcycle | null> {
  if (!isSupabaseConfigured || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("public_motorcycles").select("*").eq("id", id).maybeSingle();
  return (data as PublicMotorcycle | null) ?? null;
}

export async function getBookedRanges(id: string): Promise<{ start_date: string; end_date: string }[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("motorcycle_booked_ranges", { p_moto: id });
  return (data ?? []) as { start_date: string; end_date: string }[];
}
