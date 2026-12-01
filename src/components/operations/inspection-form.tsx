"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { createInspection } from "@/lib/actions/operations";
import { ALLOWED_IMAGE_TYPES } from "@/lib/storage";
import { INSPECTION_TYPES } from "@/types/db";
import { titleCase } from "@/lib/utils";
import type { BikeOption } from "@/components/operations/maintenance-form";

export interface BookingOption { id: string; label: string; motorcycle_id: string }

export function InspectionForm({ bikes, bookings }: { bikes: BikeOption[]; bookings: BookingOption[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await createInspection(fd);
      if (r.ok) { toast.success(r.message); form.reset(); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Motorcycle" htmlFor="i-bike">
          <Select id="i-bike" name="motorcycle_id" required>
            <option value="">Select motorcycle…</option>
            {bikes.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </Select>
        </Field>
        <Field label="Inspection type" htmlFor="i-type">
          <Select id="i-type" name="inspection_type" defaultValue="before_rental">
            {INSPECTION_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
          </Select>
        </Field>
        <Field label="Booking (optional)" htmlFor="i-booking">
          <Select id="i-booking" name="booking_id">
            <option value="">Not linked to a booking</option>
            {bookings.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </Select>
        </Field>
        <Field label="Odometer mileage (km)" htmlFor="i-km">
          <Input id="i-km" name="mileage" type="number" min={0} placeholder="e.g. 12500" />
        </Field>
        <Field label="Fuel level (%)" htmlFor="i-fuel">
          <Input id="i-fuel" name="fuel_level" type="number" min={0} max={100} defaultValue={100} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="General condition notes" htmlFor="i-cond">
          <Textarea id="i-cond" name="condition_notes" rows={3} placeholder="Brakes, tires, lights, mirrors, helmets…" />
        </Field>
        <Field label="Existing scratches or damage" htmlFor="i-dmg">
          <Textarea id="i-dmg" name="existing_damage" rows={3} placeholder="Note any scratches or dents before handover…" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <Field label="Inspection photos (up to 8 · JPG/PNG/WebP)" htmlFor="i-photos">
          <Input id="i-photos" name="photos" type="file" multiple accept={ALLOWED_IMAGE_TYPES.join(",")} className="py-2" />
        </Field>
        <label className="flex cursor-pointer items-center gap-2.5 pb-2.5 text-sm">
          <input type="checkbox" name="owner_visible" defaultChecked className="size-4 accent-[#ff5a1f]" />
          Allow motorcycle owner to view these inspection photos
        </label>
      </div>
      <Button type="submit" loading={pending}><ClipboardCheck /> Save inspection</Button>
    </form>
  );
}
