"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { motorcycleImageUrl } from "@/lib/storage";

export function BikeGallery({ paths, alt }: { paths: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const urls = paths.map(motorcycleImageUrl).filter(Boolean) as string[];

  if (urls.length === 0) {
    return (
      <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-gradient-to-br from-[#eef0f2] to-[#dfe2e6] text-sm text-muted-foreground">
        Photos coming soon
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-muted">
        <Image key={urls[i]} src={urls[i]} alt={`${alt} – photo ${i + 1}`} fill priority sizes="(min-width:1024px) 55vw, 100vw" className="animate-fade-up object-cover" />
      </div>
      {urls.length > 1 && (
        <ul className="scrollbar-none flex gap-2 overflow-x-auto">
          {urls.map((u, idx) => (
            <li key={u} className="shrink-0">
              <button type="button" onClick={() => setI(idx)} aria-label={`Show photo ${idx + 1}`} aria-current={idx === i}
                className={cn("relative block size-20 overflow-hidden rounded-xl border-2 transition-all", idx === i ? "border-brand-500" : "border-transparent opacity-70 hover:opacity-100")}>
                <Image src={u} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
