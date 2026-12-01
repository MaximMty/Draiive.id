"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { uploadMotorcycleDocument } from "@/lib/actions/operations";
import { ALLOWED_DOC_TYPES } from "@/lib/storage";
import { formatDate } from "@/lib/utils";

export interface MotoDoc {
  id: string;
  document_type: string;
  expiry_date: string | null;
  created_at: string;
}

export function MotorcycleDocumentManager({ motorcycleId, docs }: { motorcycleId: string; docs: MotoDoc[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await uploadMotorcycleDocument(motorcycleId, fd);
      if (r.ok) { toast.success(r.message); form.reset(); router.refresh(); } else toast.error(r.error);
    });
  }

  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Motorcycle documents</h2>
        <p className="text-sm text-muted-foreground">Private storage for STNK registration, tax receipts and insurance papers.</p>
      </div>
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <Field label="Type" htmlFor="md-type">
          <Select id="md-type" name="document_type" defaultValue="STNK">
            <option value="STNK">STNK (Registration)</option>
            <option value="Tax">Annual Tax</option>
            <option value="Insurance">Insurance</option>
            <option value="Owner Agreement">Owner Agreement</option>
            <option value="Other">Other</option>
          </Select>
        </Field>
        <Field label="Expiry date (optional)" htmlFor="md-exp">
          <Input id="md-exp" name="expiry_date" type="date" />
        </Field>
        <Field label="File (PDF/Image)" htmlFor="md-file">
          <Input id="md-file" name="file" type="file" accept={ALLOWED_DOC_TYPES.join(",")} required className="py-2" />
        </Field>
        <Button type="submit" variant="dark" loading={pending}><Upload /> Upload</Button>
      </form>
      {docs.length > 0 && (
        <ul className="divide-y divide-border border-t border-border pt-2 text-sm">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 py-2.5">
              <span className="inline-flex items-center gap-2">
                <FileText className="size-4 text-muted-foreground" />
                <span className="font-medium">{d.document_type}</span>
                {d.expiry_date && <span className="text-xs text-muted-foreground">· Expires {formatDate(d.expiry_date)}</span>}
              </span>
              <a href={`/api/moto-docs/${d.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
                View <ExternalLink className="size-3" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
