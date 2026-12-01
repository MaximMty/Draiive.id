import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { BikeImage } from "@/components/brand/bike-image";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, ErrorState, PageHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/server";
import { formatIDR, titleCase } from "@/lib/utils";

export const metadata: Metadata = { title: "Fleet" };

type SP = { q?: string; status?: string; ownership?: string };

export default async function AdminFleetPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase
    .from("motorcycles")
    .select("id, brand, model, year, plate_number, status, ownership_type, daily_price, is_published, is_demo, engine_capacity, profiles:owner_id(full_name), motorcycle_images(storage_path, is_primary, sort_order)")
    .order("created_at", { ascending: false });
  if (sp.status) q = q.eq("status", sp.status);
  if (sp.ownership) q = q.eq("ownership_type", sp.ownership);
  if (sp.q) {
    const term = sp.q.replace(/[%,()]/g, "").trim();
    if (term) q = q.or(`brand.ilike.%${term}%,model.ilike.%${term}%,plate_number.ilike.%${term}%`);
  }
  const { data, error } = await q;

  return (
    <>
      <PageHeader
        title="Fleet"
        description="Every motorcycle Draiive operates — company-owned and externally owned."
        actions={<Button asChild><Link href="/admin/fleet/new"><Plus /> Register motorcycle</Link></Button>}
      />

      <form className="mb-5 grid gap-3 sm:grid-cols-[1fr_180px_180px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={sp.q} placeholder="Search brand, model or plate" className="pl-10" aria-label="Search fleet" />
        </div>
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {["available", "reserved", "rented", "maintenance", "inactive"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </Select>
        <Select name="ownership" defaultValue={sp.ownership ?? ""} aria-label="Ownership">
          <option value="">All ownership</option>
          <option value="company">Company</option>
          <option value="external">External</option>
        </Select>
        <Button type="submit" variant="dark">Filter</Button>
      </form>

      {error ? (
        <ErrorState description="We couldn't load the fleet. Please refresh." />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title={sp.q || sp.status || sp.ownership ? "No motorcycles match" : "No motorcycles registered yet"}
          description="Register your first motorcycle to start accepting bookings."
          action={<Button asChild><Link href="/admin/fleet/new"><Plus /> Register motorcycle</Link></Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((m: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
            const imgs = [...(m.motorcycle_images ?? [])].sort((a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order); // eslint-disable-line @typescript-eslint/no-explicit-any
            return (
              <Link key={m.id} href={`/admin/fleet/${m.id}`} className="group">
                <Card className="overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                  <BikeImage path={imgs[0]?.storage_path} alt={`${m.brand} ${m.model}`} className="aspect-[16/9]" />
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{m.brand} {m.model}</p>
                        <p className="text-xs text-muted-foreground">{m.year} · {m.engine_capacity} cc · <span className="font-mono">{m.plate_number}</span></p>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={m.ownership_type === "company" ? "brand" : "blue"}>
                        {m.ownership_type === "company" ? "Company" : (m.profiles?.full_name || "External")}
                      </Badge>
                      {!m.is_published && <Badge>Unpublished</Badge>}
                      {m.is_demo && <Badge tone="violet">Demo</Badge>}
                      <span className="ml-auto text-sm font-semibold">{formatIDR(m.daily_price)}<span className="text-xs font-normal text-muted-foreground">/day</span></span>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
