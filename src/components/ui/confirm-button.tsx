"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState, useTransition } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Button that asks for confirmation before running an async action. */
export function ConfirmButton({
  label, title, description, confirmLabel = "Confirm", onConfirm, variant = "outline", size = "sm", danger,
  children,
}: {
  label: React.ReactNode; title: string; description?: string; confirmLabel?: string;
  onConfirm: () => Promise<void> | void; variant?: ButtonProps["variant"]; size?: ButtonProps["size"]; danger?: boolean;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <Dialog.Trigger asChild><Button type="button" variant={variant} size={size}>{label}</Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-3xl bg-white p-6 shadow-lift sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2">
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          {description && <Dialog.Description className="mt-2 text-sm text-muted-foreground">{description}</Dialog.Description>}
          {children && <div className="mt-4">{children}</div>}
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button
              type="button"
              variant={danger ? "danger" : "primary"}
              loading={pending}
              onClick={() => start(async () => { await onConfirm(); setOpen(false); })}
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
