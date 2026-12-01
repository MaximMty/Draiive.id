"use client";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/card";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-lg items-center px-4 py-16">
      <div className="w-full">
        <ErrorState
          title="Something went wrong"
          description="An unexpected error occurred. Try reloading the page — if this keeps happening, contact our Bali support team."
          action={<Button onClick={reset}>Try again</Button>}
        />
      </div>
    </div>
  );
}
