"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { adminUpdateUserAction } from "@/lib/actions/operations";
import { STAFF_PERMISSIONS, type StaffPermission, type UserRole } from "@/types/db";
import { titleCase } from "@/lib/utils";

export function UserRoleControl({
  userId, initialRole, initialPerms, initialActive, isSelf,
}: {
  userId: string;
  initialRole: UserRole;
  initialPerms: StaffPermission[];
  initialActive: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>(initialRole);
  const [perms, setPerms] = useState<StaffPermission[]>(initialPerms);
  const [active, setActive] = useState(initialActive);
  const [pending, start] = useTransition();

  function togglePerm(p: StaffPermission) {
    setPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  }

  function save() {
    start(async () => {
      const r = await adminUpdateUserAction({
        user_id: userId,
        role,
        permissions: role === "staff" ? perms : [],
        is_active: active,
      });
      if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={role}
          disabled={isSelf}
          onChange={(e) => setRole(e.target.value as UserRole)}
          aria-label="Role"
          className="h-9 w-36 text-xs"
        >
          <option value="customer">Customer</option>
          <option value="owner">Owner</option>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </Select>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
          <input type="checkbox" checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-[#ff5a1f]" />
          Active
        </label>
        <Button type="button" size="sm" variant="dark" disabled={isSelf} loading={pending} onClick={save}>
          Save
        </Button>
      </div>
      {role === "staff" && (
        <div className="flex flex-wrap gap-2">
          {STAFF_PERMISSIONS.map((p) => (
            <label key={p} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs">
              <input type="checkbox" checked={perms.includes(p)} onChange={() => togglePerm(p)} className="size-3.5 accent-[#ff5a1f]" />
              {titleCase(p)}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
