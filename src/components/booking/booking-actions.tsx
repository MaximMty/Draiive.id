"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, CreditCard, KeyRound, PackageCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { recordPayment, saveAdminNotes, transitionBooking } from "@/lib/actions/admin-bookings";
import type { BookingStatus } from "@/types/db";

function ReasonAction({ bookingId, status, label, title, description, danger, icon }: {
  bookingId: string; status: "rejected" | "cancelled"; label: string; title: string; description: string; danger?: boolean; icon?: React.ReactNode;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <ConfirmButton
      variant={danger ? "outline" : "outline"} label={<>{icon}{label}</>} title={title} description={description} confirmLabel={label} danger
      onConfirm={async () => {
        const res = await transitionBooking({ booking_id: bookingId, status, notes: reason });
        if (res.ok) { toast.success(res.message); router.refresh(); setReason(""); setErr(null); } else { toast.error(res.error); setErr(res.error); }
      }}
    >
      <Field label="Reason (shown to the customer)" htmlFor={`reason-${status}`} error={err ?? undefined}>
        <Textarea id={`reason-${status}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </Field>
    </ConfirmButton>
  );
}

export function BookingActions({ bookingId, status, canPay }: { bookingId: string; status: BookingStatus; canPay: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const go = (s: "approved" | "active" | "completed") => async () => {
    const res = await transitionBooking({ booking_id: bookingId, status: s });
    if (res.ok) { toast.success(res.message); start(() => router.refresh()); } else toast.error(res.error);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {status === "pending" && (
        <>
          <ConfirmButton variant="primary" size="md" label={<><Check /> Approve</>} title="Approve this booking?"
            description="The dates will be held for the customer, who then has a limited time to pay. Overlapping reservations are blocked automatically."
            confirmLabel="Approve" onConfirm={go("approved")} />
          <ReasonAction bookingId={bookingId} status="rejected" label="Reject" icon={<X />} danger title="Reject this booking?" description="The customer will be notified with your reason." />
        </>
      )}
      {status === "confirmed" && (
        <ConfirmButton variant="primary" size="md" label={<><KeyRound /> Mark as collected</>} title="Motorcycle collected?"
          description="The rental becomes ACTIVE and the motorcycle is marked RENTED." confirmLabel="Mark active" onConfirm={go("active")} />
      )}
      {status === "active" && (
        <ConfirmButton variant="primary" size="md" label={<><PackageCheck /> Complete rental</>} title="Complete this rental?"
          description="Confirm the motorcycle has been returned. For externally owned bikes an owner payout is created from the commission agreement."
          confirmLabel="Complete" onConfirm={go("completed")} />
      )}
      {["pending", "approved", "confirmed"].includes(status) && status !== "pending" && (
        <ReasonAction bookingId={bookingId} status="cancelled" label="Cancel booking" danger title="Cancel this booking?" description="The dates are released and the customer is notified. Recorded payments are not refunded automatically." />
      )}
      {canPay && ["approved", "confirmed", "active"].includes(status) && <PaymentButton bookingId={bookingId} />}
    </div>
  );
}

function PaymentButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <ConfirmButton
      variant="dark" size="md" label={<><CreditCard /> Record payment</>} title="Record a manual payment"
      description="Cash and bank transfers are verified immediately and written to the audit trail." confirmLabel="Record payment"
      onConfirm={async () => {
        const res = await recordPayment({ booking_id: bookingId, amount, method, reference });
        if (res.ok) { toast.success(res.message); setAmount(""); setReference(""); setErr(null); router.refresh(); } else { setErr(res.error); toast.error(res.error); }
      }}
    >
      <div className="space-y-3">
        <Field label="Amount (IDR)" htmlFor="pay-amount"><Input id="pay-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Method" htmlFor="pay-method">
          <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option>
          </Select>
        </Field>
        <Field label="Reference (optional)" htmlFor="pay-ref"><Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      </div>
    </ConfirmButton>
  );
}

export function AdminNotesForm({ bookingId, initial }: { bookingId: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={4} aria-label="Internal notes" placeholder="Internal notes — never shown to customers or owners" />
      <Button size="sm" variant="dark" loading={pending}
        onClick={() => start(async () => { const r = await saveAdminNotes(bookingId, value); if (r.ok) toast.success(r.message); else toast.error(r.error); })}>
        Save notes
      </Button>
    </div>
  );
}
