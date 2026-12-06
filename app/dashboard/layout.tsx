import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { logoutAction } from "@/actions/auth";
import { FlashToast } from "@/components/client";
import { AppShell, type NavSection } from "@/components/shell";
import { db, tenantTx } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { requireTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const TOASTS: Record<string, string> = {
  welcome: "Your workspace is ready. Welcome to FixTrack!",
  created: "Repair order created.",
  saved: "Changes saved.",
  customer: "Customer saved.",
  payment: "Payment recorded.",
  password: "Your password has been updated.",
  submitted: "Payment submitted for verification.",
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const ctx = await requireTenant();
  const { role, ent, business } = ctx;
  const [unread, announcements] = await Promise.all([
    tenantTx(ctx.businessId, (d) =>
      d.one<{ n: number }>(`select count(*)::int as n from notifications where business_id = $1 and read_at is null`, [ctx.businessId]),
    ),
    db.q<{ id: string; title: string; body: string; level: string }>(
      `select id, title, body, level from announcements where is_active order by created_at desc limit 2`,
    ),
  ]);

  const owner = role === "owner";
  const front = role === "owner" || role === "staff";

  const sections: NavSection[] = [
    {
      title: "Workspace",
      items: [
        { href: "/dashboard", label: "Overview", icon: "overview", exact: true },
        { href: "/dashboard/repairs", label: "Repair Orders", icon: "repairs" },
        ...(front ? [{ href: "/dashboard/customers", label: "Customers", icon: "customers" as const }] : []),
        ...(front ? [{ href: "/dashboard/technicians", label: "Technicians", icon: "technicians" as const }] : []),
      ],
    },
    ...(front
      ? [
          {
            title: "Finance",
            items: [
              { href: "/dashboard/transactions", label: "Transactions", icon: "transactions" as const },
              ...(owner ? [{ href: "/dashboard/expenses", label: "Expenses", icon: "expenses" as const }] : []),
              ...(owner ? [{ href: "/dashboard/reports", label: "Reports", icon: "reports" as const }] : []),
            ],
          },
        ]
      : []),
    {
      title: "Management",
      items: [
        { href: "/dashboard/notifications", label: "Notifications", icon: "notifications", badge: unread?.n ?? 0 },
        ...(owner ? [{ href: "/dashboard/team", label: "Team Members", icon: "team" as const }] : []),
      ],
    },
    {
      title: "Account",
      items: [
        { href: "/dashboard/settings", label: "Settings", icon: "settings" },
        ...(owner ? [{ href: "/dashboard/subscription", label: "Subscription", icon: "subscription" as const }] : []),
        { href: "/dashboard/support", label: "Help and Support", icon: "support" },
        ...(ctx.user.platform_role === "super_admin" ? [{ href: "/admin", label: "Platform Admin", icon: "admin" as const }] : []),
      ],
    },
  ];

  const banners: ReactNode[] = [];
  if (business.is_demo) {
    banners.push(
      <div key="demo" className="border-b border-gold/25 bg-gold/10 px-4 py-2 text-center text-[13px] text-fg lg:px-8">
        You&apos;re exploring the <b>demo workspace</b> with sample data. It resets on every deploy.{" "}
        <Link href="/register" className="font-medium text-gold underline-offset-2 hover:underline">
          Start your own free trial →
        </Link>
      </div>,
    );
  } else if (ent.readOnly) {
    banners.push(
      <div key="expired" className="border-b border-danger/25 bg-danger/10 px-4 py-2 text-center text-[13px] text-fg lg:px-8">
        Your subscription has expired. Records are read-only until you renew.{" "}
        {owner ? (
          <Link href="/dashboard/subscription" className="font-medium text-danger underline">
            Renew now
          </Link>
        ) : (
          "Please ask the shop owner to renew."
        )}
      </div>,
    );
  } else if (ent.status === "trialing" && ent.daysLeft !== null) {
    banners.push(
      <div key="trial" className="border-b border-border bg-bg2 px-4 py-2 text-center text-[13px] text-muted lg:px-8">
        Free trial · <span className="font-medium text-fg">{ent.daysLeft} day{ent.daysLeft === 1 ? "" : "s"} left</span>
        {owner ? (
          <>
            {" "}
            ·{" "}
            <Link href="/dashboard/subscription" className="font-medium text-accent hover:underline">
              Choose a plan
            </Link>
          </>
        ) : null}
      </div>,
    );
  }
  for (const a of announcements) {
    banners.push(
      <div
        key={a.id}
        className={
          a.level === "warning"
            ? "border-b border-warn/25 bg-warn/10 px-4 py-2 text-center text-[13px] text-fg lg:px-8"
            : "border-b border-info/20 bg-info/10 px-4 py-2 text-center text-[13px] text-fg lg:px-8"
        }
      >
        <b>{a.title}</b> — {a.body}
      </div>,
    );
  }

  return (
    <AppShell
      sections={sections}
      user={{ name: ctx.user.full_name, email: ctx.user.email }}
      orgName={business.name}
      orgSubtitle={`${ROLE_LABEL[role]} · ${ent.planName}`}
      logoutAction={logoutAction}
      banner={banners.length ? <div className="no-print">{banners}</div> : null}
    >
      <Suspense fallback={null}>
        <FlashToast messages={TOASTS} />
      </Suspense>
      {children}
    </AppShell>
  );
}
