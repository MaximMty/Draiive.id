"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, RotateCcw, X } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { recordRefundAction, reviewPaymentAction } from "@/lib/actions/operations";

export function PaymentReviewButtons({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  return (
    <div className="flex gap-1.5">
      <ConfirmButton
        variant="primary" size="sm" label={<><Check /> Verify</>}
        title="Verify this payment?"
        description="The payment will be marked PAID and the booking will confirm automatically if the required upfront threshold is met."
        confirmLabel="Verify payment"
        onConfirm={async () => {
          const r = await reviewPaymentAction(paymentId, true);
          if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
        }}
      />
      <ConfirmButton
        variant="outline" size="sm" danger label={<><X /> Reject</>}
        title="Reject payment proof?"
        description="The transfer will be marked rejected and will not count toward the booking."
        confirmLabel="Reject"
        onConfirm={async () => {
          const r = await reviewPaymentAction(paymentId, false, notes);
          if (r.ok) { toast.success(r.message); setNotes(""); router.refresh(); } else toast.error(r.error);
        }}
      >
        <Field label="Reason (optional)" htmlFor={`rej-${paymentId}`}>
          <Textarea id={`rej-${paymentId}`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </ConfirmButton>
    </div>
  );
}

export function RefundButton({ bookings }: { bookings: { id: string; label: string }[] }) {
  const router = useRouter();
  const [bookingId, setBookingId] = useState(bookings[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bank_transfer");
  const [reason, setReason] = useState("");

  if (!bookings.length) return null;
  return (
    <ConfirmButton
      variant="outline" size="md" danger label={<><RotateCcw /> Issue refund</>}
      title="Record a refund"
      description="Refunds cannot exceed the net paid amount for a booking and are permanently logged in the audit trail."
      confirmLabel="Record refund"
      onConfirm={async () => {
        const r = await recordRefundAction({ booking_id: bookingId, amount, method, reason });
        if (r.ok) { toast.success(r.message); setAmount(""); setReason(""); router.refresh(); } else toast.error(r.error);
      }}
    >
      <div className="space-y-3">
        <Field label="Booking" htmlFor="ref-bk">
          <Select id="ref-bk" value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
            {bookings.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </Select>
        </Field>
        <Field label="Refund amount (IDR)" htmlFor="ref-amt">
          <Input id="ref-amt" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Method" htmlFor="ref-meth">
          <Select id="ref-meth" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="bank_transfer">Bank transfer</option>
            <option value="cash">Cash</option>
          </Select>
        </Field>
        <Field label="Reason" htmlFor="ref-reason">
          <Textarea id="ref-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Security deposit returned / booking cancelled…" />
        </Field>
      </div>
    </ConfirmButton>
  );
}
