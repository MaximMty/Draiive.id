"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { updateOwnProfile } from "@/lib/actions/customer";

export function ProfileForm({
  initialName, initialPhone, email, role,
}: { initialName: string; initialPhone: string; email: string; role: string }) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await updateOwnProfile({ full_name: fullName, phone });
      if (!res.ok) { setError(res.error); toast.error(res.error); }
      else { toast.success(res.message ?? "Saved"); router.refresh(); }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email" htmlFor="p-email" hint="Contact Draiive support if you need to change your email address.">
        <Input id="p-email" value={email} disabled />
      </Field>
      <Field label="Account type" htmlFor="p-role">
        <Input id="p-role" value={role.toUpperCase()} disabled />
      </Field>
      <Field label="Full name" htmlFor="p-name">
        <Input id="p-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
      </Field>
      <Field label="Phone / WhatsApp" htmlFor="p-phone" hint="Include country code, e.g. +62 812…">
        <Input id="p-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </Field>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <Button type="submit" loading={pending}>Save profile</Button>
    </form>
  );
}
