import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  FileBarChart,
  Hourglass,
  PackageCheck,
  Plus,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { RevenueChart, StatusChart } from "@/components/charts";
import { RangeFilter } from "@/components/filters";
import { StatusBadge } from "@/components/status";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { STATUS_LABEL, REPAIR_STATUSES, type RepairStatus } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { fmtDate, fmtShortDay, peso, relTime } from "@/lib/format";
import { parseRange } from "@/lib/range";
import { BALANCE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { requireTenant } from "@/lib/tenant";
import type { SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

const OPEN = `('received','under_diagnosis','awaiting_approval','awaiting_parts','in_progress','quality_testing')`;
const TODAY = `((now() at time zone 'Asia/Manila')::date)`;
const dayStart = (expr: string) => `((${expr})::timestamp at time zone 'Asia/Manila')`;

type Counts = { total: number; pending: number; in_progress: number; completed: number; unclaimed: number; ready: number; overdue: number };
type OrderRow = { id: string; ticket_number: string; device_brand: string; device_model: string; status: string; customer_name: string; received_at: Date; estimated_completion: string | null };

export default async function OverviewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant();
  const range = parseRange(await searchParams, "30d");
  const tech = ctx.role === "technician" ? ctx.user.id : null;
  const showMoney = ctx.role !== "technician";
  const B = ctx.businessId;

  const data = await tenantTx(B, async (d) => {
    const counts = await d.one<Counts>(
      `select count(*)::int as total,
              count(*) filter (where status in ('received','under_diagnosis','awaiting_approval','awaiting_parts'))::int as pending,
              count(*) filter (where status in ('in_progress','quality_testing'))::int as in_progress,
              count(*) filter (where completed_at >= ${dayStart("$3::date")} and completed_at < ${dayStart("$4::date + 1")})::int as completed,
              count(*) filter (where status = 'ready_for_pickup' and coalesce(completed_at, updated_at) < now() - interval '7 days')::int as unclaimed,
              count(*) filter (where status = 'ready_for_pickup')::int as ready,
              count(*) filter (where estimated_completion < ${TODAY} and status in ${OPEN})::int as overdue
         from repair_orders r
        where r.business_id = $1 and r.archived_at is null and ($2::uuid is null or r.technician_id = $2)`,
      [B, tech, range.from, range.to],
    );

    const money = showMoney
      ? await d.one<{ today: number; month: number }>(
          `select coalesce(sum(v) filter (where paid_at >= ${dayStart(TODAY)}), 0)::float8 as today,
                  coalesce(sum(v), 0)::float8 as month
             from (select paid_at, case when kind = 'refund' then -amount else amount end as v
                     from payments where business_id = $1 and paid_at >= ${dayStart(`date_trunc('month', ${TODAY})`)}) x`,
          [B],
        )
      : null;

    const outstanding = showMoney
      ? await d.one<{ amount: number; n: number }>(
          `select coalesce(sum(${BALANCE_EXPR}), 0)::float8 as amount, count(*) filter (where ${BALANCE_EXPR} > 0)::int as n
             from repair_orders r ${PAID_LATERAL}
            where r.business_id = $1 and r.archived_at is null and r.status <> 'cancelled'`,
          [B],
        )
      : null;

    const customers = showMoney
      ? await d.one<{ n: number }>(`select count(*)::int as n from customers where business_id = $1 and archived_at is null`, [B])
      : null;

    const revenue = showMoney
      ? await d.q<{ day: string; value: number }>(
          `with p as (
             select (paid_at at time zone 'Asia/Manila')::date as day, case when kind = 'refund' then -amount else amount end as v
               from payments
              where business_id = $1 and paid_at >= ${dayStart("$2::date")} and paid_at < ${dayStart("$3::date + 1")})
           select to_char(g.day, 'YYYY-MM-DD') as day, coalesce(sum(p.v), 0)::float8 as value
             from generate_series($2::date::timestamp, $3::date::timestamp, interval '1 day') g(day)
             left join p on p.day = g.day::date
            group by g.day order by g.day`,
          [B, range.from, range.to],
        )
      : [];

    const statusRows = await d.q<{ status: string; n: number }>(
      `select status, count(*)::int as n from repair_orders r
        where business_id = $1 and archived_at is null and ($2::uuid is null or r.technician_id = $2) group by status`,
      [B, tech],
    );

    const recent = await d.q<OrderRow>(
      `select r.id, r.ticket_number, r.device_brand, r.device_model, r.status, c.full_name as customer_name, r.received_at, r.estimated_completion
         from repair_orders r join customers c on c.id = r.customer_id
        where r.business_id = $1 and r.archived_at is null and ($2::uuid is null or r.technician_id = $2)
        order by r.received_at desc limit 6`,
      [B, tech],
    );

    const pickups = await d.q<OrderRow>(
      `select r.id, r.ticket_number, r.device_brand, r.device_model, r.status, c.full_name as customer_name, r.received_at, r.estimated_completion
         from repair_orders r join customers c on c.id = r.customer_id
        where r.business_id = $1 and r.archived_at is null and ($2::uuid is null or r.technician_id = $2)
          and (r.status = 'ready_for_pickup' or (r.status in ${OPEN} and r.estimated_completion between ${TODAY} and ${TODAY} + 2))
        order by (r.status = 'ready_for_pickup') desc, r.estimated_completion nulls last limit 6`,
      [B, tech],
    );

    const overdue = await d.q<OrderRow>(
      `select r.id, r.ticket_number, r.device_brand, r.device_model, r.status, c.full_name as customer_name, r.received_at, r.estimated_completion
         from repair_orders r join customers c on c.id = r.customer_id
        where r.business_id = $1 and r.archived_at is null and ($2::uuid is null or r.technician_id = $2)
          and r.estimated_completion < ${TODAY} and r.status in ${OPEN}
        order by r.estimated_completion asc limit 6`,
      [B, tech],
    );

    const techs = showMoney
      ? await d.q<{ id: string; full_name: string; active: number; completed: number; avg_days: number | null }>(
          `select u.id, u.full_name,
                  count(r.id) filter (where r.status in ${OPEN})::int as active,
                  count(r.id) filter (where r.completed_at >= ${dayStart("$2::date")} and r.completed_at < ${dayStart("$3::date + 1")})::int as completed,
                  (avg(extract(epoch from (r.completed_at - r.received_at)) / 86400)
                     filter (where r.completed_at >= ${dayStart("$2::date")} and r.completed_at < ${dayStart("$3::date + 1")}))::float8 as avg_days
             from business_members m
             join users u on u.id = m.user_id
             left join repair_orders r on r.technician_id = u.id and r.business_id = m.business_id and r.archived_at is null
            where m.business_id = $1 and m.is_active
            group by u.id, u.full_name, m.role
           having m.role = 'technician' or count(r.id) > 0
            order by completed desc, active desc limit 6`,
          [B, range.from, range.to],
        )
      : [];

    const activity = await d.q<{ id: string; created_at: Date; to_status: string; note: string | null; ticket_number: string; order_id: string; actor: string | null }>(
      `select h.id, h.created_at, h.to_status, h.note, r.ticket_number, r.id as order_id, u.full_name as actor
         from repair_status_history h
         join repair_orders r on r.id = h.repair_order_id
         left join users u on u.id = h.changed_by
        where h.business_id = $1 and ($2::uuid is null or r.technician_id = $2)
        order by h.created_at desc limit 8`,
      [B, tech],
    );

    return { counts, money, outstanding, customers, revenue, statusRows, recent, pickups, overdue, techs, activity };
  });

  const c = data.counts ?? { total: 0, pending: 0, in_progress: 0, completed: 0, unclaimed: 0, ready: 0, overdue: 0 };
  const statusData = REPAIR_STATUSES.map((s) => ({
    key: s,
    label: STATUS_LABEL[s],
    value: data.statusRows.find((r) => r.status === s)?.n ?? 0,
  }));
  const revenueData = data.revenue.map((r) => ({ label: fmtShortDay(`${r.day}T00:00:00+08:00`), value: r.value }));
  const rangeTotal = data.revenue.reduce((a, b) => a + b.value, 0);
  const firstName = ctx.user.full_name.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Good day, ${firstName}`}
        description={ctx.role === "technician" ? "Your assigned repairs at a glance." : `Here's what's happening at ${ctx.business.name}.`}
        actions={<RangeFilter value={range.key} from={range.from} to={range.to} />}
      />

      {ctx.role !== "technician" ? (
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/dashboard/repairs/new" size="sm">
            <Plus /> New Repair Order
          </LinkButton>
          <LinkButton href="/dashboard/customers/new" variant="secondary" size="sm">
            <UserPlus /> Add Customer
          </LinkButton>
          <LinkButton href="/dashboard/transactions/new" variant="secondary" size="sm">
            <CreditCard /> Record Payment
          </LinkButton>
          {ctx.role === "owner" ? (
            <LinkButton href="/dashboard/reports" variant="secondary" size="sm">
              <FileBarChart /> Generate Report
            </LinkButton>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total repair orders" value={c.total} icon={<ClipboardList />} href="/dashboard/repairs" />
        <StatCard label="Pending repairs" value={c.pending} icon={<Hourglass />} tone="warn" href="/dashboard/repairs?group=pending" />
        <StatCard label="Repairs in progress" value={c.in_progress} icon={<Wrench />} href="/dashboard/repairs?group=in_progress" />
        <StatCard label="Completed repairs" value={c.completed} hint={range.label} icon={<CheckCircle2 />} tone="accent" />
        <StatCard
          label="Unclaimed devices"
          value={c.unclaimed}
          hint={`${c.ready} ready for pickup · 7+ days unclaimed`}
          icon={<PackageCheck />}
          tone="gold"
          href="/dashboard/repairs?status=ready_for_pickup"
        />
      </div>

      {showMoney ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Today's revenue" value={peso(data.money?.today)} icon={<Wallet />} tone="accent" />
          <StatCard label="Monthly revenue" value={peso(data.money?.month)} hint="This calendar month" icon={<Wallet />} />
          <StatCard
            label="Outstanding balances"
            value={peso(data.outstanding?.amount)}
            hint={`${data.outstanding?.n ?? 0} repair${data.outstanding?.n === 1 ? "" : "s"} with balance`}
            icon={<AlertTriangle />}
            tone="danger"
            href="/dashboard/reports#outstanding"
          />
          <StatCard label="Total customers" value={data.customers?.n ?? 0} icon={<Users />} href="/dashboard/customers" />
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-5">
        {showMoney ? (
          <Card className="xl:col-span-3">
            <CardHeader title="Revenue" description={`${range.label} · ${peso(rangeTotal)} collected`} />
            <div className="p-4">
              <RevenueChart data={revenueData} />
            </div>
          </Card>
        ) : null}
        <Card className={showMoney ? "xl:col-span-2" : "xl:col-span-5"}>
          <CardHeader title="Repair status distribution" description="All active and closed orders" />
          <div className="p-4">
            <StatusChart data={statusData} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <OrderList title="Recent repair orders" rows={data.recent} empty="No repair orders yet." showReceived action={<Link href="/dashboard/repairs" className="text-[13px] text-muted hover:text-fg">View all</Link>} />
        <OrderList title="Upcoming pickups" rows={data.pickups} empty="Nothing ready or due in the next 2 days." showDue />
        <OrderList title="Overdue repairs" rows={data.overdue} empty="No overdue repairs. Nice work!" showDue overdue />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {showMoney ? (
          <Card>
            <CardHeader title="Technician performance" description={range.label} />
            {data.techs.length ? (
              <ul className="divide-y divide-border">
                {data.techs.map((t) => (
                  <li key={t.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium text-fg">{t.full_name}</span>
                    <span className="num w-20 text-right text-muted">
                      <span className="text-fg">{t.active}</span> active
                    </span>
                    <span className="num w-24 text-right text-muted">
                      <span className="text-fg">{t.completed}</span> completed
                    </span>
                    <span className="num hidden w-24 text-right text-muted sm:block">{t.avg_days !== null ? `${t.avg_days.toFixed(1)} days avg` : "—"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<Wrench />} title="No technicians yet" description="Add technicians in Team Members and assign them to repairs." />
            )}
          </Card>
        ) : null}
        <Card className={showMoney ? "" : "xl:col-span-2"}>
          <CardHeader title="Recent activity" />
          {data.activity.length ? (
            <ul className="divide-y divide-border">
              {data.activity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3 text-[13px]">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="text-fg">
                      <Link href={`/dashboard/repairs/${a.order_id}`} className="font-mono text-[12px] hover:underline">
                        {a.ticket_number}
                      </Link>{" "}
                      → {STATUS_LABEL[a.to_status as RepairStatus] ?? a.to_status}
                      {a.actor ? <span className="text-muted"> · {a.actor}</span> : null}
                    </p>
                    {a.note ? <p className="mt-0.5 truncate text-muted">{a.note}</p> : null}
                  </div>
                  <span className="shrink-0 text-xs text-muted">{relTime(a.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No activity yet" description="Status changes will appear here." />
          )}
        </Card>
      </div>
    </div>
  );
}

function OrderList({
  title,
  rows,
  empty,
  showDue,
  showReceived,
  overdue,
  action,
}: {
  title: string;
  rows: OrderRow[];
  empty: string;
  showDue?: boolean;
  showReceived?: boolean;
  overdue?: boolean;
  action?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader title={title} action={action} />
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/dashboard/repairs/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-bg2/50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-fg">
                    {r.device_brand} {r.device_model}
                  </p>
                  <p className="truncate text-xs text-muted">
                    <span className="font-mono">{r.ticket_number}</span> · {r.customer_name}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusBadge status={r.status} />
                  {showDue && r.estimated_completion ? (
                    <span className={overdue ? "text-[11px] text-danger" : "text-[11px] text-muted"}>Due {fmtDate(r.estimated_completion)}</span>
                  ) : null}
                  {showReceived ? <span className="text-[11px] text-muted">{relTime(r.received_at)}</span> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={empty} className="py-10" />
      )}
    </Card>
  );
}
