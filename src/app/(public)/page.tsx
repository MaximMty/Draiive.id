import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarDays, ClipboardCheck, KeyRound, MapPin, MessageCircle, ShieldCheck, Wrench, Quote, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MotorcycleCard } from "@/components/brand/motorcycle-card";
import { EmptyState } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { getPublicBikes } from "@/lib/data/bikes";
import { CONTACT } from "@/lib/site";
import { todayBali } from "@/lib/utils";

const WHY = [
  { icon: ShieldCheck, title: "Inspected every rental", text: "Each motorcycle is checked and photographed before and after every rental, so condition is never a mystery." },
  { icon: Wrench, title: "Professionally maintained", text: "Scheduled servicing and transparent maintenance records keep every bike reliable on Bali's roads." },
  { icon: BadgeCheck, title: "Honest, fixed pricing", text: "Daily, weekly and monthly rates with a clear deposit. No surprises at pickup." },
  { icon: MessageCircle, title: "Local support", text: "A real team on the island, reachable on WhatsApp when you need help." },
];

const STEPS = [
  { icon: Search, title: "Choose your bike", text: "Pick your dates and browse what's available." },
  { icon: CalendarDays, title: "Request a booking", text: "Share your details and send a request in minutes." },
  { icon: ClipboardCheck, title: "We confirm", text: "Our team reviews and approves your request, then you pay to confirm." },
  { icon: KeyRound, title: "Pick up & ride", text: "Quick inspection at handover — then the island is yours." },
];

export default async function HomePage() {
  const { bikes, error } = await getPublicBikes({});
  const featured = bikes.slice(0, 6);
  const today = todayBali();

  return (
    <>
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-ink text-white">
        <div className="absolute -right-32 -top-40 -z-10 size-[560px] rounded-full bg-brand-500/25 blur-[120px]" aria-hidden />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_bottom_left,rgba(255,255,255,0.06),transparent_60%)]" aria-hidden />
        <div className="mx-auto max-w-7xl px-4 pb-28 pt-14 sm:px-6 sm:pb-36 sm:pt-24">
          <p className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/80">
            <MapPin className="size-3.5 text-brand-500" /> Motorcycle rental · Bali, Indonesia
          </p>
          <h1 className="mt-6 max-w-3xl animate-fade-up text-[2.6rem] font-semibold leading-[1.05] [animation-delay:80ms] sm:text-7xl">
            Ride Bali the way<br className="hidden sm:block" /> it&apos;s meant to be <span className="text-brand-500">ridden.</span>
          </h1>
          <p className="mt-5 max-w-xl animate-fade-up text-base text-white/65 [animation-delay:160ms] sm:text-lg">
            Premium, well-maintained motorcycles with transparent pricing and local support — from airport pickup to your last sunset.
          </p>
          <div className="mt-8 flex animate-fade-up flex-wrap gap-3 [animation-delay:240ms]">
            <Button asChild size="lg"><Link href="/bikes">Browse motorcycles <ArrowRight /></Link></Button>
            <Button asChild size="lg" variant="onDark"><Link href="#how-it-works">How it works</Link></Button>
          </div>
        </div>
      </section>

      {/* SEARCH */}
      <section className="relative z-10 mx-auto -mt-16 max-w-5xl px-4 sm:-mt-20 sm:px-6" aria-label="Search motorcycles">
        <form action="/bikes" method="get" className="rounded-3xl border border-border bg-white p-4 shadow-lift sm:p-6">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:gap-4">
            <Field label="Pickup date" htmlFor="start">
              <Input id="start" name="start" type="date" min={today} defaultValue={todayBali(1)} required />
            </Field>
            <Field label="Return date" htmlFor="end">
              <Input id="end" name="end" type="date" min={todayBali(1)} defaultValue={todayBali(4)} required />
            </Field>
            <Button type="submit" size="lg" className="w-full sm:w-auto"><Search /> Search bikes</Button>
          </div>
        </form>
      </section>

      {/* FEATURED */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 sm:pt-28">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">The fleet</p>
            <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Featured motorcycles</h2>
          </div>
          <Link href="/bikes" className="hidden items-center gap-1 text-sm font-semibold text-brand-600 hover:underline sm:inline-flex">
            View all <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="mt-8">
          {featured.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((b) => <MotorcycleCard key={b.id} bike={b} />)}
            </div>
          ) : (
            <EmptyState
              title={error === "not_configured" ? "Connect Supabase to show the fleet" : "No motorcycles published yet"}
              description={error === "not_configured"
                ? "Once the database is connected and bikes are registered in the admin area, they appear here automatically."
                : "Check back soon — new motorcycles are added regularly."}
            />
          )}
        </div>
      </section>

      {/* WHY */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 sm:pt-32">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Why Draiive</p>
        <h2 className="mt-2 max-w-xl text-3xl font-semibold sm:text-4xl">Built around trust and transparency</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WHY.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-border bg-surface p-6 transition-colors hover:bg-white hover:shadow-card">
              <span className="grid size-11 place-items-center rounded-xl bg-ink text-white"><Icon className="size-5" /></span>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PROCESS */}
      <section id="how-it-works" className="mx-auto mt-24 max-w-7xl scroll-mt-24 px-4 sm:mt-32 sm:px-6">
        <div className="overflow-hidden rounded-[2rem] bg-ink px-6 py-12 text-white sm:px-12 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-500">Rental process</p>
          <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Four steps to the road</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-xl bg-white/10 text-brand-500"><Icon className="size-5" /></span>
                  <span className="font-display text-sm text-white/40">0{i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/60">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* TESTIMONIALS (placeholder) */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 sm:pt-32">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Riders say</p>
        <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Testimonials</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <figure key={i} className="rounded-2xl border border-dashed border-border bg-surface p-6">
              <Quote className="size-6 text-brand-500/60" />
              <blockquote className="mt-4 text-sm text-muted-foreground">Customer reviews will appear here once real feedback has been collected.</blockquote>
              <figcaption className="mt-5 text-xs font-medium text-muted-foreground/70">Placeholder · no real customer</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* CONTACT */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 sm:pt-32">
        <div className="grid items-center gap-8 rounded-[2rem] border border-border bg-surface p-8 sm:p-12 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 className="text-3xl font-semibold sm:text-4xl">Questions before you ride?</h2>
            <p className="mt-3 max-w-md text-muted-foreground">Talk to our Bali team about pickup, long-term rentals or anything else.</p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Button asChild size="lg"><a href={CONTACT.whatsappLink} target="_blank" rel="noopener noreferrer"><MessageCircle /> WhatsApp us</a></Button>
            <Button asChild size="lg" variant="outline"><Link href="/contact">Contact page</Link></Button>
          </div>
        </div>
      </section>
    </>
  );
}
