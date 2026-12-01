"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface TabItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

/** App-like bottom navigation for phones. */
export function MobileTabBar({ items, dark }: { items: TabItem[]; dark?: boolean }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t pb-safe md:hidden",
        dark ? "border-ink-line bg-ink/95 text-white backdrop-blur-xl" : "border-border bg-white/95 backdrop-blur-xl",
      )}
    >
      <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <li key={item.href + item.label}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 px-1 pb-1 pt-2.5 text-[11px] font-medium transition-colors [&_svg]:size-5",
                  active ? "text-brand-500" : dark ? "text-white/60" : "text-muted-foreground",
                )}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
