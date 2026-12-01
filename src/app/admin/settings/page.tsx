import type { Metadata } from "next";
import { SettingsForm } from "@/components/operations/settings-form";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("key, value");
  const map: Record<string, string> = {};
  for (const row of data ?? []) {
    map[row.key] = typeof row.value === "string" ? row.value : String(row.value);
  }

  return (
    <>
      <PageHeader title="Platform settings" description="Configure booking expiry windows, upfront payment thresholds and default commission rates." />
      <Card className="max-w-2xl p-5 sm:p-6">
        <SettingsForm initial={map} />
      </Card>
    </>
  );
}
