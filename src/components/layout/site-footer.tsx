import Link from "next/link";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CONTACT } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo tone="light" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
            Premium motorcycle rental and fleet management in Bali. Well-maintained bikes, honest pricing, local support.
          </p>
        </div>
        <FooterCol title="Rent" links={[["Browse motorcycles", "/bikes"], ["How it works", "/#how-it-works"], ["My bookings", "/my-bookings"]]} />
        <FooterCol title="Company" links={[["About", "/about"], ["Contact", "/contact"], ["Sign in", "/login"]]} />
        <div>
          <h4 className="text-sm font-semibold">Get in touch</h4>
          <ul className="mt-4 space-y-3 text-sm text-white/70">
            <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" />{CONTACT.address}</li>
            <li className="flex gap-2.5"><MessageCircle className="mt-0.5 size-4 shrink-0 text-brand-500" />{CONTACT.whatsappDisplay}</li>
            <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-brand-500" />{CONTACT.email}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-white/40 sm:flex-row sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} DRAIIVE.ID. All rights reserved.</p>
          <p>Bali, Indonesia · All times shown in WITA (UTC+8)</p>
        </div>
      </div>
      <div className="h-16 md:hidden" aria-hidden />
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="mt-4 space-y-2.5 text-sm text-white/70">
        {links.map(([label, href]) => (
          <li key={href}><Link href={href} className="transition-colors hover:text-white">{label}</Link></li>
        ))}
      </ul>
    </div>
  );
}
