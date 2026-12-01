"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { submitCustomerComplaint } from "@/lib/actions/customer";
import { ALLOWED_IMAGE_TYPES } from "@/lib/storage";
import { COMPLAINT_CATEGORIES } from "@/types/db";
import { titleCase } from "@/lib/utils";

export interface BookingChoice {
  id: string;
  booking_reference: string;
  bike_label: string;
}

export function ComplaintForm({ bookings }: { bookings: BookingChoice[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await submitCustomerComplaint(fd);
      if (r.ok) { toast.success(r.message); form.reset(); router.refresh(); }
      else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Booking" htmlFor="c-booking">
          <Select id="c-booking" name="booking_id" required>
            <option value="">Select booking…</option>
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>{b.booking_reference} · {b.bike_label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Category" htmlFor="c-cat">
          <Select id="c-cat" name="category" defaultValue="mechanical">
            {COMPLAINT_CATEGORIES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="What happened?" htmlFor="c-desc" hint="Include details like where you are and if the motorcycle is safe to ride.">
        <Textarea id="c-desc" name="description" rows={4} minLength={10} required placeholder="Describe the mechanical, safety or service issue…" />
      </Field>
      <Field label="Photos (optional, up to 5 · JPG/PNG/WebP · max 5 MB each)" htmlFor="c-photos">
        <Input id="c-photos" name="photos" type="file" multiple accept={ALLOWED_IMAGE_TYPES.join(",")} className="py-2" />
      </Field>
      <Button type="submit" loading={pending}><Send /> Submit report</Button>
    </form>
  );
}
