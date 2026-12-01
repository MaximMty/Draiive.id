"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";
import type { AppNotification } from "@/types/db";

export function NotificationList({ items }: { items: AppNotification[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const unread = items.filter((i) => !i.read_at).length;

  function markAll() {
    start(async () => {
      const supabase = createClient();
      const { error } = await supabase.rpc("mark_notifications_read", { p_ids: null });
      if (error) toast.error("Could not update notifications.");
      else { toast.success("All notifications marked as read"); router.refresh(); }
    });
  }

  function markOne(id: string) {
    start(async () => {
      const supabase = createClient();
      await supabase.rpc("mark_notifications_read", { p_ids: [id] });
      router.refresh();
    });
  }

  if (!items.length) {
    return <EmptyState icon={<Bell className="size-5" />} title="No notifications yet" description="Booking updates, maintenance logs and payouts will appear here." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{unread} unread</p>
        <Button size="sm" variant="outline" disabled={!unread} loading={pending} onClick={markAll}>
          <CheckCheck /> Mark all read
        </Button>
      </div>
      <Card className="divide-y divide-border overflow-hidden">
        {items.map((n) => (
          <div key={n.id} className={cn("flex items-start justify-between gap-3 px-4 py-4 sm:px-5", !n.read_at && "bg-brand-50/40")}>
            <div className="flex gap-3">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand-500")} />
              <div>
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                <p className="mt-1 text-xs text-muted-foreground/80">{formatDateTime(n.created_at)}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {n.link && (
                <Link href={n.link} onClick={() => !n.read_at && markOne(n.id)} className="text-xs font-semibold text-brand-600 hover:underline">
                  Open
                </Link>
              )}
              {!n.read_at && (
                <button type="button" onClick={() => markOne(n.id)} className="text-xs text-muted-foreground hover:text-foreground">
                  Mark read
                </button>
              )}
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
