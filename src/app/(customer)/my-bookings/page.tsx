import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { BikeImage } from "@/components/brand/bike-image";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatIDR } from "@/lib/utils";

export const metadata: Metadata = { title: "My bookings" };

export default async function MyBookingsPage() {
  const supabase = await createClient();
  const { data: bookings } = await supabase
    .from("customer_bookings")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <>
      <PageHeader
        title="My bookings"
        description="Track booking approvals, upload required documents and manage active rentals."
        actions={<Button asChild><Link href="/bikes">Book another bike</Link></Button>}
      />

      {!bookings || bookings.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-5" />}
          title="No bookings yet"
          description="Browse our inspected Bali fleet and send a booking request in minutes."
          action={<Button asChild><Link href="/bikes">Browse motorcycles</Link></Button>}
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <Link key={b.id} href={`/my-bookings/${b.id}`} className="group block">
              <Card className="overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift">
                <div className="grid sm:grid-cols-[180px_1fr]">
                  <BikeImage path={b.primary_image} alt={`${b.brand} ${b.model}`} className="aspect-[16/10] sm:aspect-auto sm:h-full" />
                  <div className="flex flex-col justify-between p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">{b.booking_reference}</p>
                        <h2 className="text-lg font-semibold">{b.brand} {b.model}</h2>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge status={b.status} />
                        <StatusBadge status={b.payment_status} />
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-border pt-3 text-sm">
                      <div className="text-muted-foreground">
                        <p>{formatDate(b.start_date)} → {formatDate(b.end_date)} · {b.rental_days} day{b.rental_days === 1 ? "" : "s"}</p>
                        <p className="text-xs">{b.pickup_location}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-display text-lg font-semibold">{formatIDR(b.total_price)}</span>
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
                          Details <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
