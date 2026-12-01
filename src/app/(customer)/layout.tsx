import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { CustomerSubnav } from "@/components/customer/customer-subnav";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["customer", "owner", "staff", "admin"]);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-[70dvh] max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <CustomerSubnav />
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
