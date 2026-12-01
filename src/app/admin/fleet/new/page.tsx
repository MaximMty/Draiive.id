import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MotorcycleForm } from "@/components/fleet/motorcycle-form";
import { PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Register motorcycle" };

export default async function NewMotorcyclePage() {
  const supabase = await createClient();
  const { data: owners } = await supabase.from("profiles").select("id, full_name, email").eq("role", "owner").eq("is_active", true).order("full_name");
  return (
    <>
      <Link href="/admin/fleet" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Fleet</Link>
      <PageHeader title="Register motorcycle" description="Only Draiive administrators can register motorcycles — including those belonging to external owners." />
      <MotorcycleForm owners={owners ?? []} />
    </>
  );
}
