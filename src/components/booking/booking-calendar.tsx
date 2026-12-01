"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Range { start_date: string; end_date: string }

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Day is "taken" if it falls in [start, end) of any confirmed/approved/active booking. */
function isTaken(day: string, ranges: Range[]) {
  return ranges.some((r) => day >= r.start_date && day < r.end_date);
}
function rangeBlocked(start: string, end: string, ranges: Range[]) {
  return ranges.some((r) => start < r.end_date && end > r.start_date);
}

export function BookingCalendar({
  booked, today, start, end, onChange,
}: {
  booked: Range[]; today: string; start: string; end: string; onChange: (start: string, end: string) => void;
}) {
  const [y0, m0] = (start || today).split("-").map(Number);
  const [view, setView] = useState({ y: y0, m: m0 - 1 });
  const [hint, setHint] = useState<string | null>(null);

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(view.y, view.m, 1));
    const offset = (first.getUTCDay() + 6) % 7; // Monday-first
    const count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => iso(view.y, view.m, i + 1))] as (string | null)[];
  }, [view]);

  function pick(day: string) {
    setHint(null);
    if (!start || (start && end)) { onChange(day, ""); return; }
    if (day <= start) { onChange(day, ""); return; }
    if (rangeBlocked(start, day, booked)) {
      setHint("Those dates include a day that's already reserved. Pick a different return date.");
      return;
    }
    onChange(start, day);
  }

  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(view.y, view.m, 1)));
  const shift = (delta: number) => setView((v) => { const d = new Date(Date.UTC(v.y, v.m + delta, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });

  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="grid size-9 place-items-center rounded-lg hover:bg-muted"><ChevronLeft className="size-4" /></button>
        <p className="text-sm font-semibold">{title}</p>
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid size-9 place-items-center rounded-lg hover:bg-muted"><ChevronRight className="size-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1" role="grid">
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const past = day < today;
          const taken = isTaken(day, booked);
          // A day that is only the *return* day of another rental is still free to pick up on.
          const disabled = past || (taken && !(start && !end && day > start));
          const selStart = day === start;
          const selEnd = day === end;
          const inRange = start && end && day > start && day < end;
          return (
            <button
              key={day}
              type="button"
              role="gridcell"
              disabled={disabled}
              aria-selected={selStart || selEnd}
              aria-label={`${day}${taken ? " (reserved)" : ""}`}
              onClick={() => pick(day)}
              className={cn(
                "relative grid aspect-square place-items-center rounded-lg text-sm tabular-nums transition-colors",
                disabled ? "cursor-not-allowed text-muted-foreground/40" : "hover:bg-muted",
                taken && !past && "bg-red-50 text-red-400 line-through hover:bg-red-50",
                inRange && "bg-brand-50 text-brand-700",
                (selStart || selEnd) && "bg-brand-500 font-semibold text-white hover:bg-brand-500",
                day === today && !selStart && !selEnd && "ring-1 ring-ink/30",
              )}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-brand-500" /> Selected</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-red-100" /> Reserved</span>
      </div>
      {hint && <p role="alert" className="mt-2 text-xs font-medium text-red-600">{hint}</p>}
    </div>
  );
}
