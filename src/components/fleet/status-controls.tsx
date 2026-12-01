"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { setMotorcycleFlag } from "@/lib/actions/fleet";

export function FleetStatusControls({ id, maintenance, active }: { id: string; maintenance: boolean; active: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const run = (flag: "maintenance" | "active", value: boolean) => async () => {
    const res = await setMotorcycleFlag(id, flag, value);
    if (res.ok) { toast.success(res.message); start(() => router.refresh()); } else toast.error(res.error);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmButton
        label={maintenance ? "End maintenance" : "Mark under maintenance"}
        title={maintenance ? "Return from maintenance?" : "Mark as under maintenance?"}
        description={maintenance
          ? "The motorcycle becomes available again unless it has an active rental, reservation or an unresolved critical safety complaint."
          : "The motorcycle will be marked MAINTENANCE and can't be newly booked until it's returned to service."}
        confirmLabel={maintenance ? "End maintenance" : "Mark maintenance"}
        onConfirm={run("maintenance", !maintenance)}
      />
      <ConfirmButton
        label={active ? "Deactivate" : "Reactivate"} danger={active}
        title={active ? "Deactivate this motorcycle?" : "Reactivate this motorcycle?"}
        description={active ? "It will be hidden from the catalogue and marked INACTIVE. Existing bookings and history are kept." : "It will return to the normal status flow."}
        confirmLabel={active ? "Deactivate" : "Reactivate"}
        onConfirm={run("active", !active)}
      />
    </div>
  );
}
