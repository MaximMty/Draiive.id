import type { Metadata } from "next";
import { UserRoleControl } from "@/components/operations/user-role-row";
import { Badge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import type { StaffPermission, UserRole } from "@/types/db";

export const metadata: Metadata = { title: "Staff & roles" };

export default async function AdminStaffPage() {
  const me = await requireRole(["admin"]);
  const supabase = await createClient();
  const { data: users } = await supabase
    .from("profiles")
    .select("*")
    .order("role")
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <>
      <PageHeader
        title="Staff & role management"
        description="Assign Customer, Owner, Staff or Admin roles and configure granular operational permissions for staff members."
      />
      <Card className="divide-y divide-border overflow-hidden">
        {(users ?? []).map((u) => (
          <div key={u.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-semibold">{u.full_name || u.email}</p>
                {u.id === me.id && <Badge tone="brand">You</Badge>}
              </div>
              <p className="truncate text-xs text-muted-foreground">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
            </div>
            <UserRoleControl
              userId={u.id}
              initialRole={u.role as UserRole}
              initialPerms={(u.staff_permissions ?? []) as StaffPermission[]}
              initialActive={u.is_active}
              isSelf={u.id === me.id}
            />
          </div>
        ))}
      </Card>
    </>
  );
}
