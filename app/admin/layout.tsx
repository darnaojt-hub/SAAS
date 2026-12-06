import { Suspense, type ReactNode } from "react";
import { logoutAction } from "@/actions/auth";
import { FlashToast } from "@/components/client";
import { AppShell, type NavSection } from "@/components/shell";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireSuperAdmin();
  const counts = await db.one<{ payments: number; tickets: number; member: boolean }>(
    `select (select count(*) from subscription_payments where status = 'pending')::int as payments,
            (select count(*) from support_tickets where status = 'open')::int as tickets,
            exists (select 1 from business_members where user_id = $1) as member`,
    [admin.id],
  );
  const sections: NavSection[] = [
    {
      title: "Platform",
      items: [
        { href: "/admin", label: "Overview", icon: "overview", exact: true },
        { href: "/admin/businesses", label: "Businesses", icon: "businesses" },
        { href: "/admin/users", label: "Users", icon: "customers" },
        { href: "/admin/payments", label: "Payments", icon: "payments", badge: counts?.payments ?? 0 },
        { href: "/admin/plans", label: "Pricing Plans", icon: "plans" },
      ],
    },
    {
      title: "Operations",
      items: [
        { href: "/admin/announcements", label: "Announcements", icon: "announcements" },
        { href: "/admin/support", label: "Support Tickets", icon: "inbox", badge: counts?.tickets ?? 0 },
        { href: "/admin/audit-logs", label: "Audit Logs", icon: "audit" },
        { href: "/admin/settings", label: "System Settings", icon: "settings" },
      ],
    },
    ...(counts?.member ? [{ title: "Workspace", items: [{ href: "/dashboard", label: "My shop", icon: "repairs" as const }] }] : []),
  ];
  return (
    <AppShell sections={sections} user={{ name: admin.full_name, email: admin.email }} orgName="Platform Admin" orgSubtitle="Super administrator" logoutAction={logoutAction}>
      <Suspense fallback={null}>
        <FlashToast messages={{}} />
      </Suspense>
      {children}
    </AppShell>
  );
}
