"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { ownerUpdateOfflineBookingAction } from "@/lib/actions/offline-bookings";
import type { BookingStatus } from "@/types/db";

export function OwnerOfflineActions({ bookingId, status }: { bookingId: string; status: BookingStatus }) {
  const router = useRouter();
  const run = (next: "active" | "completed" | "cancelled") => async () => {
    const r = await ownerUpdateOfflineBookingAction(bookingId, next);
    if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
  };

  if (!["confirmed", "active"].includes(status)) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {status === "confirmed" && (
        <>
          <ConfirmButton
            size="sm" variant="outline" label="Start"
            title="Mark offline rental active?"
            description="Marks this motorcycle as currently rented."
            confirmLabel="Mark active"
            onConfirm={run("active")}
          />
          <ConfirmButton
            size="sm" variant="outline" danger label="Cancel"
            title="Cancel offline booking?"
            description="These dates will immediately become available for Draiive bookings again."
            confirmLabel="Cancel & free dates"
            onConfirm={run("cancelled")}
          />
        </>
      )}
      {status === "active" && (
        <ConfirmButton
          size="sm" variant="dark" label="Complete"
          title="Complete offline rental?"
          description="Marks the motorcycle as returned and available again."
          confirmLabel="Complete"
          onConfirm={run("completed")}
        />
      )}
    </div>
  );
}
