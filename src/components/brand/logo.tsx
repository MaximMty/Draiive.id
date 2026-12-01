import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, tone = "dark", href = "/" }: { className?: string; tone?: "dark" | "light"; href?: string }) {
  return (
    <Link href={href} aria-label="DRAIIVE.ID home" className={cn("group inline-flex items-center gap-2", className)}>
      <span className="grid size-8 place-items-center rounded-lg bg-brand-500 text-white shadow-sm transition-transform group-hover:-rotate-6">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 18 11 6h3.5a4.5 4.5 0 0 1 0 9H10" />
        </svg>
      </span>
      <span className={cn("font-display text-lg font-bold tracking-tight", tone === "light" ? "text-white" : "text-ink")}>
        DRAIIVE<span className="text-brand-500">.ID</span>
      </span>
    </Link>
  );
}
