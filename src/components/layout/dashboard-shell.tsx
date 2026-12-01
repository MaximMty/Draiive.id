import Link from "next/link";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NotificationBell } from "@/components/layout/notification-bell";
import { MobileTabBar, type TabItem } from "@/components/layout/mobile-tab-bar";
import { MobileNavDrawer } from "@/components/layout/mobile-nav-drawer";
import { SidebarLink } from "@/components/layout/sidebar-link";
import { logoutAction } from "@/lib/actions/auth";
import type { Profile } from "@/types/db";

export interface NavItem { href: string; label: string; icon: React.ReactNode }

/**
 * Shared dashboard chrome: dark sidebar on desktop, compact top bar + mobile drawer + bottom tab bar on phones.
 */
export function DashboardShell({
  profile, nav, area, children,
}: { profile: Profile; nav: NavItem[]; area: string; children: React.ReactNode }) {
  const tabs: TabItem[] = nav.slice(0, 5).map((n) => ({ href: n.href, label: n.label, icon: n.icon }));
  return (
    <div className="min-h-dvh bg-surface md:grid md:grid-cols-[250px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-ink p-4 text-white md:flex">
        <div className="px-2 pb-5 pt-2"><Logo tone="light" href="/" /></div>
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-widest text-white/40">{area}</p>
        <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1 scrollbar-none" aria-label={`${area} navigation`}>
          {nav.map((n) => <SidebarLink key={n.href} href={n.href} icon={n.icon} label={n.label} />)}
        </nav>
        <div className="mt-4 rounded-2xl bg-white/5 p-3">
          <p className="truncate text-sm font-medium">{profile.full_name || profile.email}</p>
          <p className="truncate text-xs text-white/50">{profile.email}</p>
          <form action={logoutAction} className="mt-3">
            <button className="inline-flex items-center gap-2 text-xs font-medium text-white/70 transition-colors hover:text-white"><LogOut className="size-3.5" /> Sign out</button>
          </form>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-xl sm:px-6 md:h-16">
          <div className="flex items-center gap-2 md:hidden">
            <MobileNavDrawer items={nav} area={area} />
            <Logo />
          </div>
          <p className="hidden text-sm text-muted-foreground md:block">Signed in as <span className="font-medium text-foreground">{profile.full_name || profile.email}</span> · <span className="capitalize">{profile.role}</span></p>
          <div className="flex items-center gap-1">
            <Link href="/" className="hidden rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted sm:block">View site</Link>
            <NotificationBell userId={profile.id} />
            <form action={logoutAction} className="md:hidden">
              <button aria-label="Sign out" className="grid size-10 place-items-center rounded-xl hover:bg-muted"><LogOut className="size-[18px]" /></button>
            </form>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 pb-28 sm:px-6 md:pb-10">{children}</main>
      </div>
      <MobileTabBar items={tabs} />
    </div>
  );
}
