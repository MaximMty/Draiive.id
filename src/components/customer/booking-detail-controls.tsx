"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, CreditCard, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { cancelOwnBooking } from "@/lib/actions/admin-bookings";
import { requestBookingExtension, submitBankTransferProof, uploadBookingDocument } from "@/lib/actions/customer";
import { ALLOWED_DOC_TYPES } from "@/lib/storage";
import { formatIDR } from "@/lib/utils";
import type { BookingStatus } from "@/types/db";

export function CancelBookingButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  return (
    <ConfirmButton
      label={<><XCircle /> Cancel request</>}
      variant="outline"
      danger
      title="Cancel this booking?"
      description="Your reservation request will be withdrawn immediately."
      confirmLabel="Cancel booking"
      onConfirm={async () => {
        const r = await cancelOwnBooking(bookingId, reason);
        if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
      }}
    >
      <Field label="Reason (optional)" htmlFor="cancel-reason">
        <Textarea id="cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Changed travel plans…" />
      </Field>
    </ConfirmButton>
  );
}

export function DocumentUploadForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [label, setLabel] = useState("passport_or_id");
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await uploadBookingDocument(bookingId, fd);
      if (r.ok) { toast.success(r.message); form.reset(); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Document type" htmlFor="doc-label">
          <Select id="doc-label" name="label" value={label} onChange={(e) => setLabel(e.target.value)}>
            <option value="passport_or_id">Passport / National ID</option>
            <option value="drivers_license">International / Motorcycle License</option>
            <option value="other_document">Other document</option>
          </Select>
        </Field>
        <Field label="File (JPG, PNG, WebP, PDF · max 10 MB)" htmlFor="doc-file">
          <Input id="doc-file" name="file" type="file" accept={ALLOWED_DOC_TYPES.join(",")} required className="py-2" />
        </Field>
      </div>
      <Button type="submit" size="sm" variant="dark" loading={pending}><Upload /> Upload document</Button>
    </form>
  );
}

export function PaymentSubmitPanel({
  bookingId, outstanding, status, midtransEnabled,
}: { bookingId: string; outstanding: number; status: BookingStatus; midtransEnabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [onlineLoading, setOnlineLoading] = useState(false);

  if (!["approved", "confirmed", "active"].includes(status) || outstanding <= 0) return null;

  async function startMidtrans() {
    setOnlineLoading(true);
    try {
      const res = await fetch("/api/payments/midtrans/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: bookingId }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error ?? "Online checkout unavailable."); return; }
      if (data.redirect_url) window.location.href = data.redirect_url;
    } catch {
      toast.error("Could not start online checkout.");
    } finally {
      setOnlineLoading(false);
    }
  }

  function onProofSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await submitBankTransferProof(bookingId, fd);
      if (r.ok) { toast.success(r.message); form.reset(); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-brand-50/70 p-4 text-sm">
        <p className="font-semibold text-ink">Outstanding balance: {formatIDR(outstanding)}</p>
        <p className="mt-1 text-muted-foreground">
          Transfer to Draiive&apos;s bank account and upload your transfer receipt below, or pay cash at pickup once arranged with our team.
        </p>
        {midtransEnabled && (
          <Button type="button" size="sm" className="mt-3" loading={onlineLoading} onClick={startMidtrans}>
            <CreditCard /> Pay online via Midtrans
          </Button>
        )}
      </div>

      <form onSubmit={onProofSubmit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount transferred (IDR)" htmlFor="tr-amount">
            <Input id="tr-amount" name="amount" type="number" min={1} defaultValue={Math.round(outstanding)} required />
          </Field>
          <Field label="Transfer reference (optional)" htmlFor="tr-ref">
            <Input id="tr-ref" name="reference" placeholder="e.g. BCA-928371" />
          </Field>
        </div>
        <Field label="Payment proof screenshot / PDF" htmlFor="tr-proof">
          <Input id="tr-proof" name="proof" type="file" accept={ALLOWED_DOC_TYPES.join(",")} required className="py-2" />
        </Field>
        <Button type="submit" loading={pending}><Upload /> Submit payment proof</Button>
      </form>
    </div>
  );
}

export function ExtensionRequestForm({ bookingId, currentEndDate }: { bookingId: string; currentEndDate: string }) {
  const router = useRouter();
  const [newEnd, setNewEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();

  // Next day after current end_date
  const minDate = (() => {
    const [y, m, d] = currentEndDate.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    return next.toISOString().slice(0, 10);
  })();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await requestBookingExtension({ booking_id: bookingId, new_end_date: newEnd, notes });
      if (r.ok) { toast.success(r.message); setNewEnd(""); setNotes(""); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Requested new return date" htmlFor="ext-date">
          <Input id="ext-date" type="date" min={minDate} value={newEnd} onChange={(e) => setNewEnd(e.target.value)} required />
        </Field>
        <Field label="Notes (optional)" htmlFor="ext-notes">
          <Input id="ext-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Extending my Bali trip…" />
        </Field>
      </div>
      <Button type="submit" size="sm" variant="outline" loading={pending}><CalendarPlus /> Request extension</Button>
    </form>
  );
}
