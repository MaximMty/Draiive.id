"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { runScheduledJobsNow, updateAppSettingsAction } from "@/lib/actions/operations";

export function SettingsForm({ initial }: { initial: Record<string, string> }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [pending, start] = useTransition();
  const [cronPending, startCron] = useTransition();

  const set = (k: string, v: string) => setValues((prev) => ({ ...prev, [k]: v }));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await updateAppSettingsAction(values);
      if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pending booking expiry (hours)" htmlFor="s-pend" hint="Unreviewed requests expire automatically after this window.">
            <Input id="s-pend" type="number" min={1} value={values["booking.pending_expiry_hours"] ?? "24"} onChange={(e) => set("booking.pending_expiry_hours", e.target.value)} />
          </Field>
          <Field label="Payment window after approval (hours)" htmlFor="s-pay" hint="Approved bookings release their dates if unpaid past this deadline.">
            <Input id="s-pay" type="number" min={1} value={values["booking.payment_window_hours"] ?? "24"} onChange={(e) => set("booking.payment_window_hours", e.target.value)} />
          </Field>
          <Field label="Minimum upfront payment (%)" htmlFor="s-upfront" hint="Percentage of total price required to confirm an approved booking.">
            <Input id="s-upfront" type="number" min={0} max={100} value={values["booking.min_upfront_percent"] ?? "50"} onChange={(e) => set("booking.min_upfront_percent", e.target.value)} />
          </Field>
          <Field label="Default Draiive commission (%)" htmlFor="s-comm" hint="Used when an external owner has no active commission agreement.">
            <Input id="s-comm" type="number" min={0} max={100} value={values["owner.default_commission_percent"] ?? "30"} onChange={(e) => set("owner.default_commission_percent", e.target.value)} />
          </Field>
        </div>
        <Field label="Customer rental requirements" htmlFor="s-req" hint="Displayed on public motorcycle pages and during booking.">
          <Textarea id="s-req" rows={3} value={values["booking.min_age_requirements"] ?? ""} onChange={(e) => set("booking.min_age_requirements", e.target.value)} />
        </Field>
        <Button type="submit" loading={pending}><Save /> Save settings</Button>
      </form>

      <div className="border-t border-border pt-6">
        <h3 className="font-semibold">Scheduled maintenance job</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Normally runs via Vercel Cron (<code className="rounded bg-muted px-1">/api/cron/scheduled</code>). Trigger it manually to expire stale reservations, dispatch reminders and refresh derived motorcycle statuses.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          loading={cronPending}
          onClick={() => startCron(async () => {
            const r = await runScheduledJobsNow();
            if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
          })}
        >
          <Play /> Run scheduled jobs now
        </Button>
      </div>
    </div>
  );
}
