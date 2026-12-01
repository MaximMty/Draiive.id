"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { createOwnerAgreement, endOwnerAgreement, markPayoutPaid } from "@/lib/actions/operations";
import { todayBali } from "@/lib/utils";

export function AgreementForm({ ownerId }: { ownerId: string }) {
  const router = useRouter();
  const [type, setType] = useState("percentage");
  const [value, setValue] = useState("30");
  const [start, setStart] = useState(todayBali());
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, startTx] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTx(async () => {
      const r = await createOwnerAgreement({
        owner_id: ownerId,
        commission_type: type,
        commission_value: value,
        agreement_start: start,
        agreement_end: end,
        notes,
      });
      if (r.ok) { toast.success(r.message); setNotes(""); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Commission type" htmlFor="ag-type">
          <Select id="ag-type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="percentage">Percentage of rental revenue (%)</option>
            <option value="fixed_per_booking">Fixed IDR per booking</option>
          </Select>
        </Field>
        <Field label={type === "percentage" ? "Draiive commission (%)" : "Commission (IDR)"} htmlFor="ag-val">
          <Input id="ag-val" type="number" min={0} max={type === "percentage" ? 100 : undefined} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} required />
        </Field>
        <Field label="Start date" htmlFor="ag-start">
          <Input id="ag-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        </Field>
        <Field label="End date (optional)" htmlFor="ag-end">
          <Input id="ag-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes (optional)" htmlFor="ag-notes">
        <Textarea id="ag-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Standard hybrid fleet partner terms…" />
      </Field>
      <Button type="submit" size="sm" loading={pending}><Plus /> Add commission agreement</Button>
    </form>
  );
}

export function EndAgreementButton({ agreementId, ownerId }: { agreementId: string; ownerId: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      variant="outline" size="sm" danger label="End"
      title="End this commission agreement?"
      description="Ending this agreement allows you to add a new active commission rate for this owner."
      confirmLabel="End agreement"
      onConfirm={async () => {
        const r = await endOwnerAgreement(agreementId, ownerId);
        if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
      }}
    />
  );
}

export function MarkPayoutPaidButton({ payoutId, ownerId }: { payoutId: string; ownerId: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  return (
    <ConfirmButton
      variant="primary" size="sm" label={<><Check /> Mark paid</>}
      title="Mark owner payout as paid?"
      description="The owner will receive a notification confirming their payout has been settled."
      confirmLabel="Mark paid"
      onConfirm={async () => {
        const r = await markPayoutPaid(payoutId, ownerId, notes);
        if (r.ok) { toast.success(r.message); setNotes(""); router.refresh(); } else toast.error(r.error);
      }}
    >
      <Field label="Transfer reference / note (optional)" htmlFor={`po-${payoutId}`}>
        <Input id={`po-${payoutId}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. BCA transfer #4829" />
      </Field>
    </ConfirmButton>
  );
}
