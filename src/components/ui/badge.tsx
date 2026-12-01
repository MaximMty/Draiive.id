import { cn, titleCase } from "@/lib/utils";

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/15",
  red: "bg-red-50 text-red-700 ring-red-600/15",
  grey: "bg-muted text-muted-foreground ring-black/5",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/15",
  brand: "bg-brand-50 text-brand-700 ring-brand-600/20",
};

const STATUS_TONE: Record<string, string> = {
  // motorcycle
  available: "green", reserved: "blue", rented: "violet", maintenance: "amber", inactive: "grey",
  // booking
  pending: "amber", approved: "blue", rejected: "red", confirmed: "green", active: "violet",
  completed: "grey", cancelled: "grey", expired: "grey",
  // payment
  unpaid: "red", partial: "amber", paid: "green", refunded: "grey",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = TONES[STATUS_TONE[status] ?? "grey"];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", tone, className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {titleCase(status)}
    </span>
  );
}

export function Badge({ children, tone = "grey", className }: { children: React.ReactNode; tone?: keyof typeof TONES; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", TONES[tone], className)}>
      {children}
    </span>
  );
}
