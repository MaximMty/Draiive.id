import Image from "next/image";
import { motorcycleImageUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

/** Neutral motorcycle silhouette used until real photography is uploaded. */
function Silhouette({ className }: { className?: string }) {
  return (
    <div className={cn("grid h-full w-full place-items-center bg-gradient-to-br from-[#eef0f2] to-[#dfe2e6] text-ink/25", className)}>
      <svg viewBox="0 0 64 40" className="w-1/2 max-w-40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="28" r="8" />
        <circle cx="52" cy="28" r="8" />
        <path d="M12 28 22 14h14l6 14M30 14l-4 14h26M36 14l6-6h6M20 14h-6" />
      </svg>
    </div>
  );
}

export function BikeImage({
  path, alt, className, priority, sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
}: { path: string | null | undefined; alt: string; className?: string; priority?: boolean; sizes?: string }) {
  const url = motorcycleImageUrl(path);
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {url ? (
        <Image src={url} alt={alt} fill sizes={sizes} priority={priority} className="object-cover transition-transform duration-500 group-hover:scale-105" />
      ) : (
        <Silhouette />
      )}
    </div>
  );
}
