import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { ProfileForm } from "@/components/customer/profile-form";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Owner profile" };

export default async function OwnerProfilePage() {
  const profile = await requireRole(["owner", "admin"]);
  return (
    <>
      <PageHeader title="Owner profile" description="Manage your contact details for Draiive operations and payout communications." />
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
