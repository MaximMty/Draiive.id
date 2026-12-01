import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">About</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-5xl">A modern mobility brand for Bali</h1>
      <div className="mt-8 space-y-5 leading-relaxed text-muted-foreground">
        <p>DRAIIVE.ID is a motorcycle rental and fleet management platform built in Bali. We operate our own motorcycles alongside bikes from trusted private owners — all registered, inspected and maintained by our team.</p>
        <p>Every rental is documented: condition checks before and after, transparent service history and clear pricing. Owners get full visibility of their bikes&apos; performance; riders get reliable machines and local support.</p>
        <p>Own a motorcycle and want it earning? Get in touch — we&apos;d love to talk about partnership.</p>
      </div>
      <div className="mt-8 flex gap-3">
        <Button asChild><Link href="/bikes">Browse motorcycles</Link></Button>
        <Button asChild variant="outline"><Link href="/contact">Become a partner</Link></Button>
      </div>
    </div>
  );
}
