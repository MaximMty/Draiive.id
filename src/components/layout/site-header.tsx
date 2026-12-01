import Link from "next/link";
import { Home, Bike, CalendarCheck, UserRound, Phone } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/layout/notification-bell";
import { MobileTabBar, type TabItem } from "@/components/layout/mobile-tab-bar";
import { getCurrentProfile, homeForRole } from "@/lib/auth";
import { logoutAction } from "@/lib/actions/auth";

const NAV = [
  { href: "/bikes", label: "Motorcycles" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export async function SiteHeader() {
  const profile = await getCurrentProfile();
  const dash = profile ? homeForRole(profile.role) : null;
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {profile ? (
              <>
                <NotificationBell userId={profile.id} />
                <Button asChild variant="dark" size="sm" className="hidden sm:inline-flex">
                  <Link href={dash!}>{profile.role === "customer" ? "My bookings" : "Dashboard"}</Link>
                </Button>
                <form action={logoutAction} className="hidden md:block">
                  <Button type="submit" variant="ghost" size="sm">Sign out</Button>
                </form>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link href="/login">Sign in</Link></Button>
                <Button asChild size="sm"><Link href="/bikes">Book a bike</Link></Button>
              </>
            )}
          </div>
        </div>
      </header>
      <MobileTabBar
        items={
          [
            { href: "/", label: "Home", icon: <Home /> },
            { href: "/bikes", label: "Bikes", icon: <Bike /> },
            profile
              ? { href: "/my-bookings", label: "Bookings", icon: <CalendarCheck /> }
              : { href: "/contact", label: "Contact", icon: <Phone /> },
            profile
              ? { href: dash!, label: profile.role === "customer" ? "Account" : "Dashboard", icon: <UserRound /> }
              : { href: "/login", label: "Sign in", icon: <UserRound /> },
          ] satisfies TabItem[]
        }
      />
    </>
  );
}
