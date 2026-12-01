"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";
import { updateComplaintAction } from "@/lib/actions/operations";
import { COMPLAINT_SEVERITIES, COMPLAINT_STATUSES, type ComplaintSeverity, type ComplaintStatus } from "@/types/db";
import { titleCase } from "@/lib/utils";

export function ComplaintTriageForm({
  id, initialSeverity, initialStatus, initialNotes,
}: { id: string; initialSeverity: ComplaintSeverity; initialStatus: ComplaintStatus; initialNotes: string }) {
  const router = useRouter();
  const [severity, setSeverity] = useState(initialSeverity);
  const [status, setStatus] = useState(initialStatus);
  const [notes, setNotes] = useState(initialNotes);
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await updateComplaintAction({ id, severity, status, resolution_notes: notes });
      if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 border-t border-border pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Severity" htmlFor={`sev-${id}`}>
          <Select id={`sev-${id}`} value={severity} onChange={(e) => setSeverity(e.target.value as ComplaintSeverity)}>
            {COMPLAINT_SEVERITIES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </Select>
        </Field>
        <Field label="Status" htmlFor={`st-${id}`}>
          <Select id={`st-${id}`} value={status} onChange={(e) => setStatus(e.target.value as ComplaintStatus)}>
            {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Resolution notes (visible to customer & owner)" htmlFor={`res-${id}`}>
        <Textarea id={`res-${id}`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Action taken, repairs completed…" />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Note: Critical open/in-progress complaints lock the bike in MAINTENANCE.</p>
        <Button type="submit" size="sm" variant="dark" loading={pending}>Update</Button>
      </div>
    </form>
  );
}
