"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/field";
import { reviewExtensionAction } from "@/lib/actions/operations";

export function ExtensionReviewButtons({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  return (
    <div className="flex gap-1.5">
      <ConfirmButton
        variant="primary" size="sm" label={<><Check /> Approve</>}
        title="Approve rental extension?"
        description="The booking's return date and pricing will be updated atomically if no other reservation overlaps."
        confirmLabel="Approve"
        onConfirm={async () => {
          const r = await reviewExtensionAction(requestId, true, notes);
          if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
        }}
      >
        <Field label="Note (optional)" htmlFor={`ext-ok-${requestId}`}>
          <Input id={`ext-ok-${requestId}`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </ConfirmButton>
      <ConfirmButton
        variant="outline" size="sm" danger label={<><X /> Decline</>}
        title="Decline extension request?"
        confirmLabel="Decline"
        onConfirm={async () => {
          const r = await reviewExtensionAction(requestId, false, notes);
          if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
        }}
      >
        <Field label="Reason (optional)" htmlFor={`ext-no-${requestId}`}>
          <Input id={`ext-no-${requestId}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Another reservation starts on that day…" />
        </Field>
      </ConfirmButton>
    </div>
  );
}
