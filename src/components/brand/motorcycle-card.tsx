import Link from "next/link";
import { Cog, Gauge, ArrowUpRight } from "lucide-react";
import { BikeImage } from "@/components/brand/bike-image";
import { StatusBadge } from "@/components/ui/badge";
import { formatIDR, titleCase } from "@/lib/utils";
import type { PublicMotorcycle } from "@/types/db";

export function MotorcycleCard({ bike, query }: { bike: PublicMotorcycle; query?: string }) {
  const bookable = bike.status === "available" || bike.status === "reserved" || bike.status === "rented";
  return (
    <Link
      href={`/bikes/${bike.id}${query ? `?${query}` : ""}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
    >
      <div className="relative aspect-[4/3]">
        <BikeImage path={bike.primary_image} alt={`${bike.brand} ${bike.model}`} className="absolute inset-0" />
        <div className="absolute left-3 top-3 flex gap-2">
          <StatusBadge status={bookable ? "available" : bike.status} className="bg-white/90 backdrop-blur" />
          {bike.is_demo && <span className="rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-medium text-white">Demo</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{bike.brand}</p>
        <h3 className="mt-0.5 text-lg font-semibold">{bike.model}</h3>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><Gauge className="size-3.5" />{bike.engine_capacity} cc</span>
          <span className="inline-flex items-center gap-1.5"><Cog className="size-3.5" />{titleCase(bike.transmission)}</span>
          <span>{titleCase(bike.category)}</span>
        </div>
        <div className="mt-5 flex items-end justify-between border-t border-border pt-4">
          <div>
            <p className="font-display text-xl font-semibold">{formatIDR(bike.daily_price)}</p>
            <p className="text-xs text-muted-foreground">per day</p>
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
            View details <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
