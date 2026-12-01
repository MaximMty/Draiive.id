"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { BookingCalendar, type Range } from "@/components/booking/booking-calendar";
import { submitBookingRequest } from "@/lib/actions/bookings";
import { bookingRequestSchema, type BookingRequestInput } from "@/lib/validation/schemas";
import { estimateRental, type PriceTiers } from "@/lib/pricing";
import { PICKUP_LOCATIONS } from "@/lib/site";
import { daysBetween, formatDate, formatIDR } from "@/lib/utils";
import type { Profile } from "@/types/db";

type Step = 1 | 2 | 3;

export function BookingWidget({
  motorcycleId, tiers, booked, today, initialStart, initialEnd, profile, bookable, requirements,
}: {
  motorcycleId: string;
  tiers: PriceTiers;
  booked: Range[];
  today: string;
  initialStart?: string;
  initialEnd?: string;
  profile: Pick<Profile, "full_name" | "phone" | "role"> | null;
  bookable: boolean;
  requirements: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<BookingRequestInput>({
    resolver: zodResolver(bookingRequestSchema),
    defaultValues: {
      motorcycle_id: motorcycleId,
      start_date: initialStart ?? "",
      end_date: initialEnd ?? "",
      pickup_location: PICKUP_LOCATIONS[0],
      return_location: PICKUP_LOCATIONS[0],
      full_name: profile?.full_name ?? "",
      phone: profile?.phone ?? "",
      notes: "",
    },
  });
  const { register, watch, setValue, handleSubmit, trigger, formState: { errors } } = form;
  const [s, e] = watch(["start_date", "end_date"]);
  const days = s && e && e > s ? daysBetween(s, e) : 0;
  const price = estimateRental(tiers, days);
  const values = watch();

  const next = encodeURIComponent(`/bikes/${motorcycleId}${s && e ? `?start=${s}&end=${e}` : ""}`);

  if (!bookable) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">This motorcycle is currently out of service and can&apos;t be booked.</p>;
  }

  async function goDetails() {
    if (!s || !e || e <= s) { toast.error("Select your pickup and return dates first."); return; }
    setStep(2);
  }
  async function goReview() {
    const ok = await trigger(["pickup_location", "return_location", "full_name", "phone", "notes"]);
    if (ok) setStep(3);
  }

  const submit = handleSubmit((v) => {
    setServerError(null);
    start(async () => {
      const res = await submitBookingRequest(v);
      if (!res.ok) { setServerError(res.error); toast.error(res.error); return; }
      toast.success("Booking request submitted");
      router.push(`/my-bookings/${res.data.id}`);
    });
  });

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <ol className="flex items-center gap-2 text-xs font-medium" aria-label="Booking steps">
        {["Dates", "Your details", "Review"].map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-2">
            <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] ${step >= i + 1 ? "bg-brand-500 text-white" : "bg-muted text-muted-foreground"}`}>{i + 1}</span>
            <span className={step === i + 1 ? "text-foreground" : "text-muted-foreground"}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="space-y-4">
          <BookingCalendar booked={booked} today={today} start={s} end={e} onChange={(a, b) => { setValue("start_date", a); setValue("end_date", b); }} />
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Pickup</p><p className="font-medium">{s ? formatDate(s) : "Select date"}</p></div>
            <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Return</p><p className="font-medium">{e ? formatDate(e) : "Select date"}</p></div>
          </div>
          <PriceSummary days={days} price={price} />
          <Button type="button" size="lg" className="w-full" onClick={goDetails} disabled={!days}>Continue <ArrowRight /></Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {!profile ? (
            <div className="rounded-2xl bg-surface p-5 text-center">
              <p className="font-semibold">Sign in to continue</p>
              <p className="mt-1 text-sm text-muted-foreground">Your dates are saved — you&apos;ll come straight back here.</p>
              <div className="mt-4 flex justify-center gap-2">
                <Button asChild><Link href={`/login?next=${next}`}>Sign in</Link></Button>
                <Button asChild variant="outline"><Link href="/register">Create account</Link></Button>
              </div>
            </div>
          ) : (
            <>
              <Field label="Full name" htmlFor="b-name" error={errors.full_name?.message}>
                <Input id="b-name" autoComplete="name" aria-invalid={!!errors.full_name} {...register("full_name")} />
              </Field>
              <Field label="Phone / WhatsApp" htmlFor="b-phone" error={errors.phone?.message}>
                <Input id="b-phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register("phone")} />
              </Field>
              <Field label="Pickup location" htmlFor="b-pick" error={errors.pickup_location?.message}>
                <Input id="b-pick" list="locations" aria-invalid={!!errors.pickup_location} {...register("pickup_location")} />
              </Field>
              <Field label="Return location" htmlFor="b-ret" error={errors.return_location?.message}>
                <Input id="b-ret" list="locations" aria-invalid={!!errors.return_location} {...register("return_location")} />
              </Field>
              <datalist id="locations">{PICKUP_LOCATIONS.map((l) => <option key={l} value={l} />)}</datalist>
              <Field label="Notes (optional)" htmlFor="b-notes" error={errors.notes?.message}>
                <Textarea id="b-notes" rows={3} placeholder="Flight number, helmet sizes, delivery details…" {...register("notes")} />
              </Field>
              <p className="rounded-xl bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mr-1 inline size-3.5 text-brand-600" />
                Requirements: {requirements} You&apos;ll be asked to upload your documents after your request is approved.
              </p>
            </>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(1)}><ArrowLeft /> Back</Button>
            {profile && <Button type="button" className="flex-1" onClick={goReview}>Review booking <ArrowRight /></Button>}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <dl className="divide-y divide-border rounded-2xl border border-border text-sm">
            {([
              ["Dates", `${formatDate(values.start_date)} → ${formatDate(values.end_date)} (${days} day${days === 1 ? "" : "s"})`],
              ["Pickup", values.pickup_location],
              ["Return", values.return_location],
              ["Name", values.full_name],
              ["Phone", values.phone],
            ] as const).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
          <PriceSummary days={days} price={price} />
          <p className="text-xs text-muted-foreground">
            Submitting sends a <strong>request</strong>. Our team reviews it, and once approved you&apos;ll be asked to pay to confirm. The final price is calculated by our system when you submit.
          </p>
          {serverError && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{serverError}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(2)} disabled={pending}><ArrowLeft /> Back</Button>
            <Button type="submit" size="lg" className="flex-1" loading={pending}>Submit request</Button>
          </div>
        </div>
      )}
    </form>
  );
}

function PriceSummary({ days, price }: { days: number; price: ReturnType<typeof estimateRental> }) {
  if (!price) return <p className="rounded-xl bg-muted p-4 text-center text-sm text-muted-foreground">Select dates to see your price.</p>;
  return (
    <div className="space-y-2 rounded-2xl bg-ink p-4 text-sm text-white">
      <div className="flex justify-between"><span className="text-white/60">Rental · {days} day{days === 1 ? "" : "s"} (≈ {formatIDR(price.perDay)}/day)</span><span>{formatIDR(price.subtotal)}</span></div>
      <div className="flex justify-between"><span className="text-white/60">Security deposit (refundable)</span><span>{formatIDR(price.deposit)}</span></div>
      <div className="flex justify-between border-t border-white/15 pt-2 text-base font-semibold"><span>Estimated total</span><span>{formatIDR(price.total)}</span></div>
    </div>
  );
}
