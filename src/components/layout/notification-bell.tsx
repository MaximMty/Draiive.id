"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";
import type { AppNotification } from "@/types/db";

export function NotificationBell({ userId, tone = "light" }: { userId: string; tone?: "light" | "dark" }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [supabase] = useState(() => createClient());

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("notifications")
      .select("id, title, message, notification_type, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    setItems((data as AppNotification[]) ?? []);
    setLoaded(true);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    const fetchInitial = async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, title, message, notification_type, link, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (!active) return;
      setItems((data as AppNotification[]) ?? []);
      setLoaded(true);
    };
    void fetchInitial();
    // Realtime: new rows for this user arrive instantly (RLS filters the stream).
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => { void load(); })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [load, supabase, userId]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const unread = items.filter((n) => !n.read_at).length;

  async function markAllRead() {
    await supabase.rpc("mark_notifications_read", { p_ids: null });
    await load();
  }
  async function markOne(id: string) {
    await supabase.rpc("mark_notifications_read", { p_ids: [id] });
    await load();
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        className={cn("relative grid size-10 place-items-center rounded-xl transition-colors",
          tone === "dark" ? "text-white hover:bg-white/10" : "text-foreground hover:bg-muted")}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-50 max-h-[70dvh] overflow-hidden rounded-2xl border border-border bg-white text-foreground shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            <button onClick={markAllRead} disabled={!unread} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 disabled:text-muted-foreground">
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          </div>
          <ul className="max-h-[56dvh] divide-y divide-border overflow-y-auto">
            {!loaded && <li className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</li>}
            {loaded && items.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">You&apos;re all caught up.</li>}
            {items.map((n) => {
              const body = (
                <div className="flex gap-3 px-4 py-3">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand-500")} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground/80">{formatDateTime(n.created_at)}</p>
                  </div>
                </div>
              );
              return (
                <li key={n.id} className={cn(!n.read_at && "bg-brand-50/40")}>
                  {n.link ? (
                    <Link href={n.link} onClick={() => { setOpen(false); void markOne(n.id); }} className="block hover:bg-muted/60">{body}</Link>
                  ) : (
                    <button className="block w-full text-left hover:bg-muted/60" onClick={() => void markOne(n.id)}>{body}</button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
