import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { ProfileForm } from "@/components/customer/profile-form";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "My profile" };

export default async function MyProfilePage() {
  const profile = await requireRole(["customer", "owner", "staff", "admin"]);
  return (
    <>
      <PageHeader title="My profile" description="Keep your contact details up to date for smooth pickup and support." />
      <Card className="max-w-lg p-5 sm:p-6">
        <ProfileForm
          initialName={profile.full_name}
          initialPhone={profile.phone ?? ""}
          email={profile.email}
          role={profile.role}
        />
      </Card>
    </>
  );
}
