import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Cog, Gauge, Calendar, Palette, Layers } from "lucide-react";
import { BikeGallery } from "@/components/brand/bike-gallery";
import { BookingWidget } from "@/components/booking/booking-widget";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getBookedRanges, getPublicBike } from "@/lib/data/bikes";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatIDR, titleCase, todayBali } from "@/lib/utils";

type Params = { id: string };
type SP = { start?: string; end?: string };
const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const bike = await getPublicBike((await params).id);
  return { title: bike ? `${bike.brand} ${bike.model}` : "Motorcycle" };
}

export default async function BikeDetailPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const bike = await getPublicBike(id);
  if (!bike) notFound();

  const supabase = await createClient();
  const [booked, profile, { data: req }] = await Promise.all([
    getBookedRanges(id),
    getCurrentProfile(),
    supabase.from("public_settings").select("value").eq("key", "booking.min_age_requirements").maybeSingle(),
  ]);
  const requirements = typeof req?.value === "string" ? req.value : "A valid ID and motorcycle driving licence are required.";
  const bookable = bike.status !== "maintenance" && bike.status !== "inactive";

  const specs = [
    { icon: Gauge, label: "Engine", value: `${bike.engine_capacity} cc` },
    { icon: Cog, label: "Transmission", value: titleCase(bike.transmission) },
    { icon: Calendar, label: "Year", value: String(bike.year) },
    { icon: Layers, label: "Category", value: titleCase(bike.category) },
    ...(bike.color ? [{ icon: Palette, label: "Colour", value: bike.color }] : []),
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
      <Link href="/bikes" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All motorcycles
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-12">
        <div className="space-y-8">
          <BikeGallery paths={bike.image_paths} alt={`${bike.brand} ${bike.model}`} />

          <section>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={bike.status} />
              {bike.is_demo && <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-medium text-white">Demo record</span>}
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{bike.brand}</p>
            <h1 className="mt-1 text-3xl font-semibold sm:text-5xl">{bike.model}</h1>
            {bike.description && <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{bike.description}</p>}
          </section>

          <section aria-label="Specifications" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {specs.map(({ icon: Icon, label, value }) => (
              <Card key={label} className="flex items-center gap-3 p-4 shadow-none">
                <span className="grid size-10 place-items-center rounded-xl bg-muted"><Icon className="size-[18px]" /></span>
                <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-sm font-semibold">{value}</p></div>
              </Card>
            ))}
          </section>

          {bike.features.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Features</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {bike.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm"><Check className="size-4 text-brand-600" />{f}</li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="text-lg font-semibold">Pricing</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[["Daily", bike.daily_price], ["Weekly", bike.weekly_price], ["Monthly", bike.monthly_price]].map(([label, v]) => (
                <Card key={label as string} className="p-4 shadow-none">
                  <p className="text-xs text-muted-foreground">{label as string}</p>
                  <p className="mt-1 font-display text-xl font-semibold">{v ? formatIDR(v as number) : "—"}</p>
                </Card>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">Refundable security deposit: <strong className="text-foreground">{formatIDR(bike.deposit_amount)}</strong></p>
          </section>

          <section>
            <h2 className="text-lg font-semibold">Rental requirements</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{requirements}</p>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-baseline justify-between">
              <p><span className="font-display text-3xl font-semibold">{formatIDR(bike.daily_price)}</span> <span className="text-sm text-muted-foreground">/ day</span></p>
            </div>
            <BookingWidget
              motorcycleId={bike.id}
              tiers={{ daily_price: bike.daily_price, weekly_price: bike.weekly_price, monthly_price: bike.monthly_price, deposit_amount: bike.deposit_amount }}
              booked={booked}
              today={todayBali()}
              initialStart={date(sp.start)}
              initialEnd={date(sp.end)}
              profile={profile ? { full_name: profile.full_name, phone: profile.phone, role: profile.role } : null}
              bookable={bookable}
              requirements={requirements}
            />
          </Card>
        </aside>
      </div>
    </div>
  );
}
