import { Logo } from "@/components/brand/logo";
import { SetupRequired } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/20 blur-3xl" aria-hidden />
        <div className="absolute -bottom-32 -left-16 size-96 rounded-full bg-brand-500/10 blur-3xl" aria-hidden />
        <Logo tone="light" />
        <div className="relative">
          <p className="font-display text-4xl font-semibold leading-tight">Ride Bali<br />on your terms.</p>
          <p className="mt-4 max-w-sm text-white/60">Inspected motorcycles, transparent pricing and a team on the island when you need us.</p>
        </div>
        <p className="relative text-xs text-white/40">© {new Date().getFullYear()} DRAIIVE.ID · Bali, Indonesia</p>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="lg:hidden"><Logo /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {!isSupabaseConfigured && <div className="mb-6"><SetupRequired /></div>}
          {children}
        </div>
      </main>
    </div>
  );
}
