"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { loginAction, registerAction } from "@/lib/actions/auth";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "@/lib/validation/schemas";

export function LoginForm({ next }: { next?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    start(async () => {
      const res = await loginAction(values, next);
      // On success the action redirects; we only get here on failure.
      if (res && !res.ok) { setError(res.error); toast.error(res.error); }
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" aria-invalid={!!errors.email} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register("password")} />
      </Field>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={pending}>Sign in</Button>
      <p className="text-center text-sm text-muted-foreground">
        New to Draiive? <Link href="/register" className="font-semibold text-brand-600 hover:underline">Create an account</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit((values) => {
    setError(null);
    start(async () => {
      const res = await registerAction(values);
      if (res && !res.ok) { setError(res.error); toast.error(res.error); }
      else if (res && res.ok) { setDone(res.message ?? "Account created."); toast.success("Account created"); }
    });
  });

  if (done) {
    return (
      <div className="rounded-2xl bg-emerald-50 p-5 text-sm text-emerald-900">
        <p className="font-semibold">Almost there</p>
        <p className="mt-1">{done}</p>
        <Button asChild className="mt-4" variant="dark"><Link href="/login">Go to sign in</Link></Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Full name" htmlFor="full_name" error={errors.full_name?.message}>
        <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...register("full_name")} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" aria-invalid={!!errors.email} {...register("email")} />
      </Field>
      <Field label="Phone / WhatsApp" htmlFor="phone" error={errors.phone?.message} hint="Include your country code, e.g. +62…">
        <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" aria-invalid={!!errors.phone} {...register("phone")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters with a letter and a number.">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
      </Field>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={pending}>Create account</Button>
      <p className="text-center text-sm text-muted-foreground">
        Already registered? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
