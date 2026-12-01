"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImagePlus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteMotorcycleImage, setPrimaryImage, uploadMotorcycleImages } from "@/lib/actions/fleet";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, motorcycleImageUrl } from "@/lib/storage";
import type { MotorcycleImage } from "@/types/db";

export function ImageManager({ motorcycleId, images }: { motorcycleId: string; images: MotorcycleImage[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [clientError, setClientError] = useState<string | null>(null);

  function onSelect(files: FileList | null) {
    setClientError(null);
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      if (!ALLOWED_IMAGE_TYPES.includes(f.type)) { setClientError(`${f.name}: only JPG, PNG or WebP.`); return; }
      if (f.size > MAX_IMAGE_BYTES) { setClientError(`${f.name}: must be under 5 MB.`); return; }
    }
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files", f));
    start(async () => {
      const res = await uploadMotorcycleImages(motorcycleId, fd);
      if (!res.ok) { toast.error(res.error); setClientError(res.error); }
      else { toast.success(res.message ?? "Uploaded"); router.refresh(); }
      if (input.current) input.current.value = "";
    });
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Photos</h2>
          <p className="text-sm text-muted-foreground">JPG, PNG or WebP · up to 5 MB each. The cover photo shows in the catalogue.</p>
        </div>
        <Button type="button" onClick={() => input.current?.click()} loading={pending}><ImagePlus /> Upload</Button>
        <input ref={input} type="file" multiple accept={ALLOWED_IMAGE_TYPES.join(",")} className="sr-only" aria-label="Upload photos" onChange={(e) => onSelect(e.target.files)} />
      </div>
      {clientError && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{clientError}</p>}
      {images.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted-foreground">No photos yet. Upload at least one before publishing.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img) => {
            const url = motorcycleImageUrl(img.storage_path);
            return (
              <li key={img.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-muted">
                {url && <Image src={url} alt="" fill sizes="(min-width:1024px) 20vw, 45vw" className="object-cover" />}
                {img.is_primary && <span className="absolute left-2 top-2 rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-semibold text-white">Cover</span>}
                <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1.5 bg-gradient-to-t from-black/60 to-transparent p-2">
                  {!img.is_primary && (
                    <button type="button" aria-label="Set as cover photo" title="Set as cover"
                      onClick={() => start(async () => { const r = await setPrimaryImage(motorcycleId, img.id); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); })}
                      className="grid size-8 place-items-center rounded-lg bg-white/90 hover:bg-white"><Star className="size-4" /></button>
                  )}
                  <ConfirmButton
                    variant="subtle" size="icon" label={<Trash2 className="size-4" />}
                    title="Delete this photo?" description="The photo will be removed from the listing permanently." confirmLabel="Delete" danger
                    onConfirm={async () => { const r = await deleteMotorcycleImage(motorcycleId, img.id); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
