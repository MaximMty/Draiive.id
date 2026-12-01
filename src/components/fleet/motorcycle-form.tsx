"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { createMotorcycle, updateMotorcycle } from "@/lib/actions/fleet";
import { motorcycleSchema, type MotorcycleFormInput, type MotorcycleFormOutput } from "@/lib/validation/schemas";
import { MOTORCYCLE_CATEGORIES, TRANSMISSIONS, type Motorcycle } from "@/types/db";
import { titleCase } from "@/lib/utils";

export interface OwnerOption { id: string; full_name: string; email: string }

const s = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export function MotorcycleForm({ motorcycle, owners }: { motorcycle?: Motorcycle; owners: OwnerOption[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const editing = !!motorcycle;

  const { register, handleSubmit, watch, getValues, setError: setFieldError, formState: { errors } } =
    useForm<MotorcycleFormInput, unknown, MotorcycleFormOutput>({
      resolver: zodResolver(motorcycleSchema),
      defaultValues: {
        ownership_type: motorcycle?.ownership_type ?? "company",
        owner_id: motorcycle?.owner_id ?? "",
        brand: motorcycle?.brand ?? "",
        model: motorcycle?.model ?? "",
        year: s(motorcycle?.year ?? new Date().getFullYear()),
        plate_number: motorcycle?.plate_number ?? "",
        category: motorcycle?.category ?? "scooter",
        engine_capacity: s(motorcycle?.engine_capacity),
        transmission: motorcycle?.transmission ?? "automatic",
        color: motorcycle?.color ?? "",
        mileage: s(motorcycle?.mileage ?? 0),
        description: motorcycle?.description ?? "",
        features: motorcycle?.features?.join(", ") ?? "",
        daily_price: s(motorcycle?.daily_price),
        weekly_price: s(motorcycle?.weekly_price),
        monthly_price: s(motorcycle?.monthly_price),
        deposit_amount: s(motorcycle?.deposit_amount ?? 0),
        is_published: motorcycle?.is_published ?? false,
      },
    });
  const ownership = watch("ownership_type");

  const submit = (raw: MotorcycleFormInput) => {
    setError(null);
    start(async () => {
      const res = editing ? await updateMotorcycle(motorcycle!.id, raw) : await createMotorcycle(raw);
      if (!res.ok) {
        setError(res.error);
        Object.entries(res.fieldErrors ?? {}).forEach(([k, message]) => setFieldError(k as keyof MotorcycleFormInput, { message }));
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Saved");
      if (!editing && "data" in res && res.data) router.push(`/admin/fleet/${(res.data as { id: string }).id}`);
      else router.refresh();
    });
  };

  const e = errors;
  return (
    <form
      // Validate client-side, then post the raw (pre-transform) values; the server re-validates.
      onSubmit={handleSubmit(() => submit(getValues()))}
      className="space-y-6"
      noValidate
    >
      <Card className="space-y-5 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Ownership</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ownership type" htmlFor="ownership_type" error={e.ownership_type?.message}>
            <Select id="ownership_type" {...register("ownership_type")}>
              <option value="company">Company-owned (Draiive)</option>
              <option value="external">External owner</option>
            </Select>
          </Field>
          {ownership === "external" && (
            <Field label="Owner" htmlFor="owner_id" error={e.owner_id?.message} hint={owners.length === 0 ? "No owners yet — add one under Owners first." : undefined}>
              <Select id="owner_id" aria-invalid={!!e.owner_id} {...register("owner_id")}>
                <option value="">Select owner…</option>
                {owners.map((o) => <option key={o.id} value={o.id}>{o.full_name || o.email} ({o.email})</option>)}
              </Select>
            </Field>
          )}
        </div>
      </Card>

      <Card className="space-y-5 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Motorcycle</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Brand" htmlFor="brand" error={e.brand?.message}><Input id="brand" aria-invalid={!!e.brand} {...register("brand")} /></Field>
          <Field label="Model" htmlFor="model" error={e.model?.message}><Input id="model" aria-invalid={!!e.model} {...register("model")} /></Field>
          <Field label="Year" htmlFor="year" error={e.year?.message}><Input id="year" inputMode="numeric" aria-invalid={!!e.year} {...register("year")} /></Field>
          <Field label="Plate number" htmlFor="plate_number" error={e.plate_number?.message}><Input id="plate_number" className="uppercase" aria-invalid={!!e.plate_number} {...register("plate_number")} /></Field>
          <Field label="Category" htmlFor="category" error={e.category?.message}>
            <Select id="category" {...register("category")}>{MOTORCYCLE_CATEGORIES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select>
          </Field>
          <Field label="Engine (cc)" htmlFor="engine_capacity" error={e.engine_capacity?.message}><Input id="engine_capacity" inputMode="numeric" aria-invalid={!!e.engine_capacity} {...register("engine_capacity")} /></Field>
          <Field label="Transmission" htmlFor="transmission" error={e.transmission?.message}>
            <Select id="transmission" {...register("transmission")}>{TRANSMISSIONS.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</Select>
          </Field>
          <Field label="Colour" htmlFor="color" error={e.color?.message}><Input id="color" {...register("color")} /></Field>
          <Field label="Mileage (km)" htmlFor="mileage" error={e.mileage?.message}><Input id="mileage" inputMode="numeric" aria-invalid={!!e.mileage} {...register("mileage")} /></Field>
        </div>
        <Field label="Description" htmlFor="description" error={e.description?.message}><Textarea id="description" rows={4} {...register("description")} /></Field>
        <Field label="Features" htmlFor="features" hint="Comma-separated, e.g. ABS, Keyless start, USB charging" error={e.features?.message}><Input id="features" {...register("features")} /></Field>
      </Card>

      <Card className="space-y-5 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Pricing (IDR)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Daily price" htmlFor="daily_price" error={e.daily_price?.message}><Input id="daily_price" inputMode="numeric" aria-invalid={!!e.daily_price} {...register("daily_price")} /></Field>
          <Field label="Weekly price" htmlFor="weekly_price" error={e.weekly_price?.message} hint="Optional"><Input id="weekly_price" inputMode="numeric" aria-invalid={!!e.weekly_price} {...register("weekly_price")} /></Field>
          <Field label="Monthly price" htmlFor="monthly_price" error={e.monthly_price?.message} hint="Optional"><Input id="monthly_price" inputMode="numeric" aria-invalid={!!e.monthly_price} {...register("monthly_price")} /></Field>
          <Field label="Security deposit" htmlFor="deposit_amount" error={e.deposit_amount?.message}><Input id="deposit_amount" inputMode="numeric" aria-invalid={!!e.deposit_amount} {...register("deposit_amount")} /></Field>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-1 size-4 accent-[#ff5a1f]" {...register("is_published")} />
          <span>
            <span className="block text-sm font-semibold">Publish on the website</span>
            <span className="block text-sm text-muted-foreground">Published motorcycles appear in the public catalogue and can be booked. Add photos before publishing.</span>
          </span>
        </label>
      </Card>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={pending}>Cancel</Button>
        <Button type="submit" loading={pending}>{editing ? "Save changes" : "Register motorcycle"}</Button>
      </div>
    </form>
  );
}

