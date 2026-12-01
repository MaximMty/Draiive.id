"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { createServiceRecord } from "@/lib/actions/operations";
import { ALLOWED_DOC_TYPES } from "@/lib/storage";
import { SERVICE_TYPES } from "@/types/db";
import { titleCase, todayBali } from "@/lib/utils";

export interface BikeOption { id: string; label: string; mileage: number }
export interface ComplaintOption { id: string; label: string }

export function MaintenanceForm({
  bikes, complaints = [], defaultBikeId, defaultComplaintId,
}: { bikes: BikeOption[]; complaints?: ComplaintOption[]; defaultBikeId?: string; defaultComplaintId?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await createServiceRecord(fd);
      if (r.ok) { toast.success(r.message); form.reset(); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Motorcycle" htmlFor="m-bike">
          <Select id="m-bike" name="motorcycle_id" defaultValue={defaultBikeId ?? ""} required>
            <option value="">Select motorcycle…</option>
            {bikes.map((b) => <option key={b.id} value={b.id}>{b.label} ({b.mileage.toLocaleString("id-ID")} km)</option>)}
          </Select>
        </Field>
        <Field label="Service type" htmlFor="m-type">
          <Select id="m-type" name="service_type" defaultValue="oil_change">
            {SERVICE_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
          </Select>
        </Field>
        <Field label="Service date" htmlFor="m-date">
          <Input id="m-date" name="service_date" type="date" defaultValue={todayBali()} required />
        </Field>
        <Field label="Mileage (km)" htmlFor="m-km">
          <Input id="m-km" name="mileage" type="number" min={0} placeholder="e.g. 12500" />
        </Field>
        <Field label="Cost (IDR)" htmlFor="m-cost">
          <Input id="m-cost" name="cost" type="number" min={0} defaultValue={0} />
        </Field>
        <Field label="Service provider / workshop" htmlFor="m-prov">
          <Input id="m-prov" name="service_provider" placeholder="e.g. AHASS Canggu" />
        </Field>
        <Field label="Next service date" htmlFor="m-next-date">
          <Input id="m-next-date" name="next_service_date" type="date" />
        </Field>
        <Field label="Next service mileage (km)" htmlFor="m-next-km">
          <Input id="m-next-km" name="next_service_mileage" type="number" min={0} placeholder="e.g. 15000" />
        </Field>
        {complaints.length > 0 && (
          <Field label="Related complaint (optional)" htmlFor="m-comp">
            <Select id="m-comp" name="complaint_id" defaultValue={defaultComplaintId ?? ""}>
              <option value="">None</option>
              {complaints.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          </Field>
        )}
      </div>
      <Field label="Work performed / notes" htmlFor="m-desc">
        <Textarea id="m-desc" name="description" rows={3} placeholder="Parts replaced, fluids, observations…" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <Field label="Receipts / photos (optional · max 5 files)" htmlFor="m-files">
          <Input id="m-files" name="files" type="file" multiple accept={ALLOWED_DOC_TYPES.join(",")} className="py-2" />
        </Field>
        <label className="flex cursor-pointer items-center gap-2.5 pb-2.5 text-sm">
          <input type="checkbox" name="owner_visible" defaultChecked className="size-4 accent-[#ff5a1f]" />
          Share uploaded receipts/photos with motorcycle owner
        </label>
      </div>
      <Button type="submit" loading={pending}><Plus /> Log maintenance record</Button>
    </form>
  );
}
