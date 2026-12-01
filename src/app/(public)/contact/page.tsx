import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  const items = [
    { icon: MessageCircle, title: "WhatsApp", value: CONTACT.whatsappDisplay, href: CONTACT.whatsappLink, cta: "Message us" },
    { icon: Mail, title: "Email", value: CONTACT.email, href: `mailto:${CONTACT.email}`, cta: "Send email" },
    { icon: MapPin, title: "Visit", value: CONTACT.address, href: `https://maps.google.com/?q=${encodeURIComponent(CONTACT.address)}`, cta: "Open in Maps" },
    { icon: Clock, title: "Hours", value: "Daily · 08:00 – 20:00 WITA" },
  ];
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Contact</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-5xl">We&apos;re here to help</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">Questions about a rental, long-term deals or becoming a bike partner? Reach the Bali team any day.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {items.map(({ icon: Icon, title, value, href, cta }) => (
          <Card key={title} className="flex flex-col p-6">
            <span className="grid size-11 place-items-center rounded-xl bg-ink text-white"><Icon className="size-5" /></span>
            <h2 className="mt-4 text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{value}</p>
            {href && cta && (
              <Button asChild variant="outline" size="sm" className="mt-5 self-start">
                <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{cta}</a>
              </Button>
            )}
          </Card>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">Contact details shown are placeholders — update them in <code>src/lib/site.ts</code> before launch.</p>
    </div>
  );
}
