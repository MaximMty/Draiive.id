import type { Metadata } from "next";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { MotorcycleCard } from "@/components/brand/motorcycle-card";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, SetupRequired } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { getBikeFilterOptions, getPublicBikes } from "@/lib/data/bikes";
import { TRANSMISSIONS } from "@/types/db";
import { titleCase, todayBali } from "@/lib/utils";

export const metadata: Metadata = { title: "Motorcycles" };

type SP = Record<string, string | undefined>;
const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

const CC_BUCKETS = [
  { value: "", label: "Any engine" },
  { value: "0-125", label: "Up to 125 cc" },
  { value: "126-160", label: "126 – 160 cc" },
  { value: "161-300", label: "161 – 300 cc" },
  { value: "301-2000", label: "300 cc +" },
];

export default async function BikesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [minCc, maxCc] = (sp.cc ?? "").split("-").map(num);
  const start = date(sp.start);
  const end = date(sp.end);
  const datesInvalid = !!(start && end && end <= start);

  const [{ bikes, error }, options] = await Promise.all([
    getPublicBikes({
      brand: sp.brand, category: sp.category, transmission: sp.transmission,
      minPrice: num(sp.min), maxPrice: num(sp.max), minCc: minCc || undefined, maxCc,
      availability: sp.availability, start: datesInvalid ? undefined : start, end: datesInvalid ? undefined : end, sort: sp.sort,
    }),
    getBikeFilterOptions(),
  ]);

  const carry = new URLSearchParams();
  if (start) carry.set("start", start);
  if (end) carry.set("end", end);
  const hasFilters = Object.entries(sp).some(([k, v]) => v && !["start", "end"].includes(k));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">The fleet</p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-5xl">Choose your motorcycle</h1>
        <p className="mt-2 text-muted-foreground">
          {start && end && !datesInvalid ? `Available ${start} → ${end}` : "Select dates to see what's available for your trip."}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside>
          <details className="group rounded-2xl border border-border bg-white shadow-card lg:open:block" open>
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold lg:pointer-events-none">
              <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" /> Filters</span>
              <span className="text-xs font-normal text-muted-foreground lg:hidden">Tap to toggle</span>
            </summary>
            <form method="get" className="space-y-4 border-t border-border p-5">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pickup" htmlFor="f-start"><Input id="f-start" name="start" type="date" min={todayBali()} defaultValue={start} /></Field>
                <Field label="Return" htmlFor="f-end"><Input id="f-end" name="end" type="date" min={todayBali(1)} defaultValue={end} /></Field>
              </div>
              {datesInvalid && <p role="alert" className="text-xs font-medium text-red-600">Return date must be after pickup.</p>}
              <Field label="Brand" htmlFor="f-brand">
                <Select id="f-brand" name="brand" defaultValue={sp.brand ?? ""}>
                  <option value="">All brands</option>
                  {options.brands.map((b) => <option key={b} value={b}>{b}</option>)}
                </Select>
              </Field>
              <Field label="Category" htmlFor="f-cat">
                <Select id="f-cat" name="category" defaultValue={sp.category ?? ""}>
                  <option value="">All categories</option>
                  {options.categories.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
                </Select>
              </Field>
              <Field label="Transmission" htmlFor="f-trans">
                <Select id="f-trans" name="transmission" defaultValue={sp.transmission ?? ""}>
                  <option value="">Any</option>
                  {TRANSMISSIONS.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
                </Select>
              </Field>
              <Field label="Engine" htmlFor="f-cc">
                <Select id="f-cc" name="cc" defaultValue={sp.cc ?? ""}>
                  {CC_BUCKETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Min price/day" htmlFor="f-min"><Input id="f-min" name="min" inputMode="numeric" placeholder="0" defaultValue={sp.min} /></Field>
                <Field label="Max price/day" htmlFor="f-max"><Input id="f-max" name="max" inputMode="numeric" placeholder="Any" defaultValue={sp.max} /></Field>
              </div>
              <Field label="Availability" htmlFor="f-av">
                <Select id="f-av" name="availability" defaultValue={sp.availability ?? ""}>
                  <option value="">Show all</option>
                  <option value="available">Available now only</option>
                </Select>
              </Field>
              <Field label="Sort by" htmlFor="f-sort">
                <Select id="f-sort" name="sort" defaultValue={sp.sort ?? ""}>
                  <option value="">Price: low to high</option>
                  <option value="price_desc">Price: high to low</option>
                  <option value="cc_desc">Engine size</option>
                </Select>
              </Field>
              <div className="flex gap-2 pt-1">
                <Button type="submit" className="flex-1">Apply</Button>
                {(hasFilters || start || end) && <Button asChild variant="outline"><Link href="/bikes">Reset</Link></Button>}
              </div>
            </form>
          </details>
        </aside>

        <section aria-live="polite">
          {error === "not_configured" ? (
            <SetupRequired />
          ) : error ? (
            <ErrorState description="We couldn't load the fleet right now. Please refresh in a moment." />
          ) : bikes.length === 0 ? (
            <EmptyState
              title="No motorcycles match"
              description="Try different dates or loosen a filter."
              action={<Button asChild variant="dark"><Link href="/bikes">Clear filters</Link></Button>}
            />
          ) : (
            <>
              <p className="mb-4 text-sm text-muted-foreground">{bikes.length} motorcycle{bikes.length === 1 ? "" : "s"}</p>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {bikes.map((b) => <MotorcycleCard key={b.id} bike={b} query={carry.toString()} />)}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
