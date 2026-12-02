"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { createOfflineBookingAction } from "@/lib/actions/offline-bookings";
import { estimateRental } from "@/lib/pricing";
import { PICKUP_LOCATIONS } from "@/lib/site";
import { daysBetween, formatIDR, todayBali } from "@/lib/utils";

export interface OfflineBikeOption {
  id: string;
  label: string;
  daily_price: number;
  weekly_price: number | null;
  monthly_price: number | null;
  deposit_amount: number;
}

export interface CustomerOption {
  id: string;
  label: string;
}

export function OfflineBookingDialog({
  mode,
  bikes,
  customers = [],
  defaultBikeId,
  triggerLabel,
}: {
  mode: "admin" | "owner";
  bikes: OfflineBikeOption[];
  customers?: CustomerOption[];
  defaultBikeId?: string;
  triggerLabel?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [bikeId, setBikeId] = useState(defaultBikeId ?? bikes[0]?.id ?? "");
  const [startDate, setStartDate] = useState(todayBali());
  const [endDate, setEndDate] = useState(todayBali(3));
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [pickup, setPickup] = useState(PICKUP_LOCATIONS[0]);
  const [retLoc, setRetLoc] = useState(PICKUP_LOCATIONS[0]);
  const [customSubtotal, setCustomSubtotal] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [paidOffline, setPaidOffline] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank_transfer">("cash");
  const [paymentRef, setPaymentRef] = useState("");
  const [markActive, setMarkActive] = useState(false);
  const [notes, setNotes] = useState("");

  const selectedBike = bikes.find((b) => b.id === bikeId);
  const days = startDate && endDate && endDate > startDate ? daysBetween(startDate, endDate) : 0;
  const est = selectedBike && days > 0 ? estimateRental(selectedBike, days) : null;

  function reset() {
    setError(null);
    setCustomerId("");
    setCustomerName("");
    setCustomerPhone("");
    setCustomSubtotal("");
    setDepositAmount("");
    setPaidOffline(true);
    setPaymentMethod("cash");
    setPaymentRef("");
    setMarkActive(false);
    setNotes("");
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createOfflineBookingAction({
        motorcycle_id: bikeId,
        start_date: startDate,
        end_date: endDate,
        customer_id: mode === "admin" ? customerId : "",
        customer_name: customerName,
        customer_phone: customerPhone,
        pickup_location: pickup,
        return_location: retLoc,
        custom_subtotal: customSubtotal,
        deposit_amount: depositAmount,
        paid_offline: paidOffline,
        payment_method: paymentMethod,
        payment_ref: paymentRef,
        mark_active: markActive,
        notes,
      });
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      reset();
      setOpen(false);
      router.refresh();
    });
  }

  if (!bikes.length) return null;

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!pending) { setOpen(o); if (!o) setError(null); } }}>
      <Dialog.Trigger asChild>
        <Button type="button" size="sm">
          <CalendarPlus /> {triggerLabel ?? (mode === "owner" ? "Record offline booking" : "Add offline booking")}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-x-3 bottom-3 top-auto z-50 mx-auto max-h-[90dvh] max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-lift sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-semibold">
                {mode === "owner" ? "Record offline booking / block dates" : "Record offline booking"}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-muted-foreground">
                {mode === "owner"
                  ? "Immediately blocks these dates on your motorcycle so Draiive cannot double-book it online."
                  : "Record a walk-in or WhatsApp booking paid offline. Dates are locked immediately to prevent double bookings."}
              </Dialog.Description>
            </div>
            <button type="button" onClick={() => !pending && setOpen(false)} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Motorcycle" htmlFor="off-bike">
              <Select id="off-bike" value={bikeId} onChange={(e) => setBikeId(e.target.value)} required>
                {bikes.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Pickup date" htmlFor="off-start">
                <Input id="off-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </Field>
              <Field label="Return date" htmlFor="off-end">
                <Input id="off-end" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </Field>
            </div>

            {est && (
              <div className="rounded-xl bg-surface px-3.5 py-2.5 text-xs text-muted-foreground">
                Standard rate for <strong>{days} day{days === 1 ? "" : "s"}</strong>: <strong className="text-foreground">{formatIDR(est.subtotal)}</strong>
                {mode === "admin" && est.deposit > 0 ? ` + ${formatIDR(est.deposit)} deposit` : ""}
              </div>
            )}

            {mode === "admin" && customers.length > 0 && (
              <Field label="Existing customer account (optional)" htmlFor="off-cid" hint="Leave blank for a walk-in customer without an account.">
                <Select id="off-cid" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">Walk-in / no account</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </Select>
              </Field>
            )}

            {(!customerId || mode === "owner") && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={mode === "owner" ? "Renter / reason" : "Customer name"} htmlFor="off-name">
                  <Input
                    id="off-name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={mode === "owner" ? "e.g. Direct client / Personal use" : "e.g. John Doe"}
                    required={!customerId}
                  />
                </Field>
                <Field label="Phone / WhatsApp (optional)" htmlFor="off-phone">
                  <Input id="off-phone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+62 812…" />
                </Field>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Agreed rental price (IDR)" htmlFor="off-sub" hint="Leave blank to use standard rate.">
                <Input id="off-sub" type="number" min={0} value={customSubtotal} onChange={(e) => setCustomSubtotal(e.target.value)} placeholder={est ? String(est.subtotal) : "Auto"} />
              </Field>
              {mode === "admin" && (
                <Field label="Security deposit (IDR)" htmlFor="off-dep" hint="Leave blank for bike default.">
                  <Input id="off-dep" type="number" min={0} value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} placeholder={est ? String(est.deposit) : "0"} />
                </Field>
              )}
            </div>

            {mode === "admin" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Pickup location" htmlFor="off-pick">
                  <Input id="off-pick" list="off-locs" value={pickup} onChange={(e) => setPickup(e.target.value)} />
                </Field>
                <Field label="Return location" htmlFor="off-ret">
                  <Input id="off-ret" list="off-locs" value={retLoc} onChange={(e) => setRetLoc(e.target.value)} />
                </Field>
                <datalist id="off-locs">{PICKUP_LOCATIONS.map((l) => <option key={l} value={l} />)}</datalist>
              </div>
            )}

            <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input type="checkbox" checked={paidOffline} onChange={(e) => setPaidOffline(e.target.checked)} className="size-4 accent-[#ff5a1f]" />
                Already paid offline
              </label>
              {paidOffline && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Payment method" htmlFor="off-meth">
                    <Select id="off-meth" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as "cash" | "bank_transfer")}>
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank transfer</option>
                    </Select>
                  </Field>
                  <Field label="Reference / receipt (optional)" htmlFor="off-ref">
                    <Input id="off-ref" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="e.g. CASH-042" />
                  </Field>
                </div>
              )}
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={markActive} onChange={(e) => setMarkActive(e.target.checked)} className="size-4 accent-[#ff5a1f]" />
                Motorcycle already picked up (mark rental Active now)
              </label>
            </div>

            <Field label="Notes (optional)" htmlFor="off-notes">
              <Textarea id="off-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Booked via WhatsApp, walk-in, personal trip…" />
            </Field>

            {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
              <Button type="submit" loading={pending}>Save & block dates</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
