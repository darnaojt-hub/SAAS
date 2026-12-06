import { Bell } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { markAllReadAction } from "@/actions/workspace";
import { ActionButton } from "@/components/form";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { fmtDateTime, relTime } from "@/lib/format";
import { requireTenant } from "@/lib/tenant";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const ctx = await requireTenant();
  const rows = await tenantTx(ctx.businessId, (d) =>
    d.q<{ id: string; title: string; body: string | null; link: string | null; read_at: Date | null; created_at: Date }>(
      `select id, title, body, link, read_at, created_at from notifications
        where business_id = $1 and (user_id is null or user_id = $2)
        order by created_at desc limit 100`,
      [ctx.businessId, ctx.user.id],
    ),
  );
  const unread = rows.filter((r) => !r.read_at).length;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        actions={unread ? <ActionButton action={markAllReadAction}>Mark all as read</ActionButton> : null}
      />
      <Card>
        {rows.length ? (
          <ul className="divide-y divide-border">
            {rows.map((n) => {
              const inner = (
                <div className={cn("flex gap-3 px-5 py-4", n.link && "hover:bg-bg2/50")}>
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-accent")} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm", n.read_at ? "text-muted" : "font-medium text-fg")}>{n.title}</p>
                    {n.body ? <p className="mt-0.5 text-[13px] text-muted">{n.body}</p> : null}
                  </div>
                  <span className="shrink-0 text-xs text-muted" title={fmtDateTime(n.created_at)}>
                    {relTime(n.created_at)}
                  </span>
                </div>
              );
              return <li key={n.id}>{n.link?.startsWith("/") ? <Link href={n.link}>{inner}</Link> : inner}</li>;
            })}
          </ul>
        ) : (
          <EmptyState icon={<Bell />} title="No notifications yet" description="New repairs, approvals and pickups will show up here." />
        )}
      </Card>
    </div>
  );
}
