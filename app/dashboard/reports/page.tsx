import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/client";
import { RangeFilter, SegmentLinks } from "@/components/filters";
import { Alert, Card, CardHeader, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { UpgradeCard } from "@/components/upgrade";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { fmtDate, peso } from "@/lib/format";
import { parseRange } from "@/lib/range";
import { BALANCE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { requireTenant } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner"]);
  if (!ctx.ent.features.includes("advanced_reports")) {
    return (
      <div>
        <PageHeader title="Reports" />
        <UpgradeCard feature="Financial reports" isOwner />
      </div>
    );
  }
  const sp = await searchParams;
  const range = parseRange(sp, "month");
  const group = ["day", "week", "month"].includes(str(sp.group)) ? str(sp.group) : "day";
  const B = ctx.businessId;

  const data = await tenantTx(B, async (d) => {
    const args = [B, range.from, range.to];
    const inRange = `paid_at >= ($2::date::timestamp at time zone 'Asia/Manila') and paid_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila')`;
    const summary = await d.one<{ collected: number; refunds: number; expenses: number; received: number; completed: number }>(
      `select
         (select coalesce(sum(amount) filter (where kind <> 'refund'), 0) from payments where business_id = $1 and ${inRange})::float8 as collected,
         (select coalesce(sum(amount) filter (where kind = 'refund'), 0) from payments where business_id = $1 and ${inRange})::float8 as refunds,
         (select coalesce(sum(amount), 0) from expenses where business_id = $1 and spent_on between $2::date and $3::date)::float8 as expenses,
         (select count(*) from repair_orders where business_id = $1 and received_at >= ($2::date::timestamp at time zone 'Asia/Manila')
            and received_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila'))::int as received,
         (select count(*) from repair_orders where business_id = $1 and completed_at >= ($2::date::timestamp at time zone 'Asia/Manila')
            and completed_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila'))::int as completed`,
      args,
    );
    const sales = await d.q<{ period: string; n: number; collected: number; refunds: number }>(
      `select to_char(date_trunc('${group}', (paid_at at time zone 'Asia/Manila')), 'YYYY-MM-DD') as period,
              count(*)::int as n,
              coalesce(sum(amount) filter (where kind <> 'refund'), 0)::float8 as collected,
              coalesce(sum(amount) filter (where kind = 'refund'), 0)::float8 as refunds
         from payments where business_id = $1 and ${inRange}
        group by 1 order by 1 desc`,
      args,
    );
    const byMethod = await d.q<{ method: PaymentMethod; amount: number; n: number }>(
      `select method, sum(case when kind = 'refund' then -amount else amount end)::float8 as amount, count(*)::int as n
         from payments where business_id = $1 and ${inRange} group by method order by amount desc`,
      args,
    );
    const expenses = await d.q<{ category: string; amount: number }>(
      `select category, sum(amount)::float8 as amount from expenses
        where business_id = $1 and spent_on between $2::date and $3::date group by category order by amount desc`,
      args,
    );
    const outstanding = await d.q<{ id: string; ticket_number: string; customer: string; phone: string | null; status: string; received_at: Date; balance: number }>(
      `select r.id, r.ticket_number, c.full_name as customer, c.phone, r.status, r.received_at, ${BALANCE_EXPR}::float8 as balance
         from repair_orders r join customers c on c.id = r.customer_id ${PAID_LATERAL}
        where r.business_id = $1 and r.archived_at is null and r.status <> 'cancelled' and ${BALANCE_EXPR} > 0
        order by r.received_at asc limit 200`,
      [B],
    );
    return { summary, sales, byMethod, expenses, outstanding };
  });

  const s = data.summary ?? { collected: 0, refunds: 0, expenses: 0, received: 0, completed: 0 };
  const net = s.collected - s.refunds;
  const profit = net - s.expenses;
  const outstandingTotal = data.outstanding.reduce((a, r) => a + r.balance, 0);
  const exportQs = `range=custom&from=${range.from}&to=${range.to}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={`${ctx.business.name} · ${range.label}`}
        actions={
          <div className="no-print flex gap-2">
            <PrintButton label="Print / PDF" />
          </div>
        }
      />
      <div className="no-print flex flex-wrap items-center gap-2">
        <RangeFilter value={range.key} from={range.from} to={range.to} />
        <SegmentLinks
          param="group"
          value={group}
          options={[
            { value: "day", label: "Daily" },
            { value: "week", label: "Weekly" },
            { value: "month", label: "Monthly" },
          ]}
        />
      </div>

      <Alert tone="neutral">Reports are operational summaries to help run your shop — not official accounting or tax documents.</Alert>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <StatCard label="Net revenue" value={peso(net)} hint={`${peso(s.refunds)} refunded`} tone="accent" />
        <StatCard label="Expenses" value={peso(s.expenses)} tone="danger" />
        <StatCard label="Estimated gross profit" value={peso(profit)} hint="Net revenue − expenses" tone="gold" />
        <StatCard label="Repairs received" value={s.received} />
        <StatCard label="Repairs completed" value={s.completed} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader
            title={`${group === "day" ? "Daily" : group === "week" ? "Weekly" : "Monthly"} sales`}
            action={
              <a href={`/api/export/sales?${exportQs}&group=${group}`} className="no-print inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
            }
          />
          {data.sales.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{group === "day" ? "Date" : group === "week" ? "Week of" : "Month"}</Th>
                  <Th className="text-right">Transactions</Th>
                  <Th className="text-right">Collected</Th>
                  <Th className="text-right">Refunds</Th>
                  <Th className="text-right">Net</Th>
                </tr>
              </thead>
              <tbody>
                {data.sales.map((r) => (
                  <tr key={r.period}>
                    <Td>{group === "month" ? r.period.slice(0, 7) : fmtDate(r.period)}</Td>
                    <Td className="num text-right">{r.n}</Td>
                    <Td className="num text-right">{peso(r.collected)}</Td>
                    <Td className="num text-right text-muted">{peso(r.refunds)}</Td>
                    <Td className="num text-right font-medium">{peso(r.collected - r.refunds)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title="No sales in this period" />
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="By payment method" />
            {data.byMethod.length ? (
              <ul className="divide-y divide-border">
                {data.byMethod.map((m) => (
                  <li key={m.method} className="flex justify-between px-5 py-2.5 text-[13px]">
                    <span>
                      {PAYMENT_METHOD_LABEL[m.method]} <span className="text-muted">({m.n})</span>
                    </span>
                    <span className="num font-medium">{peso(m.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No payments.</p>
            )}
          </Card>
          <Card>
            <CardHeader
              title="Expenses by category"
              action={
                <a href={`/api/export/expenses?${exportQs}`} className="no-print inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
                  <Download className="h-3.5 w-3.5" /> CSV
                </a>
              }
            />
            {data.expenses.length ? (
              <ul className="divide-y divide-border">
                {data.expenses.map((e) => (
                  <li key={e.category} className="flex justify-between px-5 py-2.5 text-[13px]">
                    <span>{e.category}</span>
                    <span className="num font-medium">{peso(e.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">
                No expenses. <Link href="/dashboard/expenses" className="underline">Add one</Link>
              </p>
            )}
          </Card>
        </div>
      </div>

      <Card id="outstanding" className="overflow-hidden">
        <CardHeader
          title="Outstanding balances"
          description={`${data.outstanding.length} repair${data.outstanding.length === 1 ? "" : "s"} · ${peso(outstandingTotal)} total (all time)`}
          action={
            <a href="/api/export/outstanding" className="no-print inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
          }
        />
        {data.outstanding.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Ticket</Th>
                <Th>Customer</Th>
                <Th>Contact</Th>
                <Th>Received</Th>
                <Th className="text-right">Balance</Th>
              </tr>
            </thead>
            <tbody>
              {data.outstanding.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Link href={`/dashboard/repairs/${r.id}`} className="font-mono text-[12.5px] hover:underline">
                      {r.ticket_number}
                    </Link>
                  </Td>
                  <Td>{r.customer}</Td>
                  <Td className="text-muted">{r.phone ?? "—"}</Td>
                  <Td className="text-muted">{fmtDate(r.received_at)}</Td>
                  <Td className="num text-right font-medium">{peso(r.balance)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No outstanding balances" description="Everyone is paid up." />
        )}
      </Card>
    </div>
  );
}
