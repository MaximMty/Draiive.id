import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Create your account</h1>
      <p className="mb-8 mt-2 text-sm text-muted-foreground">Book motorcycles and follow every step of your rental.</p>
      <RegisterForm />
    </>
  );
}
