import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/card";
import { NotificationList } from "@/components/layout/notification-list";
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/types/db";

export const metadata: Metadata = { title: "Notifications" };

export default async function OwnerNotificationsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, title, message, notification_type, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <>
      <PageHeader title="Notifications" description="Alerts when your motorcycles are booked, serviced, inspected or paid out." />
      <NotificationList items={(data ?? []) as AppNotification[]} />
    </>
  );
}
