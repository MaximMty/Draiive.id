"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, MessageSquareWarning, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/my-bookings", label: "My bookings", icon: CalendarCheck },
  { href: "/my-reports", label: "Reports & issues", icon: MessageSquareWarning },
  { href: "/my-profile", label: "My profile", icon: UserRound },
];

export function CustomerSubnav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account sections" className="mb-8 flex gap-2 overflow-x-auto border-b border-border pb-3 scrollbar-none">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors",
              active ? "bg-ink text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
