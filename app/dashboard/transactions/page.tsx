import { Download, Plus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { voidPaymentAction } from "@/actions/payments";
import { ParamSelect, RangeFilter } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Pagination, StatCard, Table, Td, Th } from "@/components/ui";
import { PAYMENT_KINDS, PAYMENT_KIND_LABEL, PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type PaymentKind, type PaymentMethod } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { fmtDateTime, peso } from "@/lib/format";
import { parseRange } from "@/lib/range";
import { requireTenant } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Transactions" };
const PAGE_SIZE = 30;

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner", "staff"]);
  const sp = await searchParams;
  const range = parseRange(sp, "30d");
  const method = str(sp.method);
  const kind = str(sp.kind);
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const params: unknown[] = [ctx.businessId, range.from, range.to];
  const where = [
    "p.business_id = $1",
    "p.paid_at >= ($2::date::timestamp at time zone 'Asia/Manila')",
    "p.paid_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila')",
  ];
  if ((PAYMENT_METHODS as readonly string[]).includes(method)) {
    params.push(method);
    where.push(`p.method = $${params.length}`);
  }
  if ((PAYMENT_KINDS as readonly string[]).includes(kind)) {
    params.push(kind);
    where.push(`p.kind = $${params.length}`);
  }
  const w = where.join(" and ");

  const data = await tenantTx(ctx.businessId, async (d) => {
    const totals = await d.one<{ n: number; collected: number; refunds: number }>(
      `select count(*)::int as n,
              coalesce(sum(amount) filter (where kind <> 'refund'), 0)::float8 as collected,
              coalesce(sum(amount) filter (where kind = 'refund'), 0)::float8 as refunds
         from payments p where ${w}`,
      params,
    );
    const byMethod = await d.q<{ method: PaymentMethod; amount: number }>(
      `select method, sum(case when kind = 'refund' then -amount else amount end)::float8 as amount
         from payments p where ${w} group by method order by amount desc`,
      params,
    );
    const rows = await d.q<{
      id: string;
      kind: PaymentKind;
      method: PaymentMethod;
      amount: number;
      reference: string | null;
      paid_at: Date;
      repair_order_id: string | null;
      ticket_number: string | null;
      customer_name: string | null;
      received_by: string | null;
    }>(
      `select p.id, p.kind, p.method, p.amount::float8 as amount, p.reference, p.paid_at, p.repair_order_id,
              r.ticket_number, c.full_name as customer_name, u.full_name as received_by
         from payments p
         left join repair_orders r on r.id = p.repair_order_id
         left join customers c on c.id = p.customer_id
         left join users u on u.id = p.received_by
        where ${w}
        order by p.paid_at desc
        limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
      params,
    );
    return { totals, byMethod, rows };
  });

  const t = data.totals ?? { n: 0, collected: 0, refunds: 0 };
  const pages = Math.max(1, Math.ceil(t.n / PAGE_SIZE));
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && k !== "page") qs.set(k, v);

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Deposits, payments and refunds collected."
        actions={
          <>
            <a href={`/api/export/payments?${qs}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-fg hover:bg-bg2">
              <Download className="h-4 w-4" /> CSV
            </a>
            <LinkButton href="/dashboard/transactions/new">
              <Plus /> Record Payment
            </LinkButton>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RangeFilter value={range.key} from={range.from} to={range.to} />
        <ParamSelect param="method" label="Method" allLabel="All methods" options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
        <ParamSelect param="kind" label="Type" allLabel="All types" options={PAYMENT_KINDS.filter((k) => k !== "sale").map((k) => ({ value: k, label: PAYMENT_KIND_LABEL[k] }))} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Collected" value={peso(t.collected)} hint={range.label} tone="accent" />
        <StatCard label="Refunds" value={peso(t.refunds)} />
        <StatCard label="Net" value={peso(t.collected - t.refunds)} />
        <StatCard
          label="Top method"
          value={data.byMethod[0] ? PAYMENT_METHOD_LABEL[data.byMethod[0].method] : "—"}
          hint={data.byMethod[0] ? peso(data.byMethod[0].amount) : undefined}
        />
      </div>

      <Card className="overflow-hidden">
        {data.rows.length ? (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Repair</Th>
                  <Th>Customer</Th>
                  <Th>Type</Th>
                  <Th>Method</Th>
                  <Th>Reference</Th>
                  <Th>Received by</Th>
                  <Th className="text-right">Amount</Th>
                  {ctx.role === "owner" ? <Th /> : null}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((p) => (
                  <tr key={p.id} className="hover:bg-bg2/50">
                    <Td className="whitespace-nowrap text-muted">{fmtDateTime(p.paid_at)}</Td>
                    <Td>
                      {p.repair_order_id ? (
                        <Link href={`/dashboard/repairs/${p.repair_order_id}`} className="font-mono text-[12.5px] hover:underline">
                          {p.ticket_number}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td>{p.customer_name ?? "—"}</Td>
                    <Td>
                      <Badge tone={p.kind === "refund" ? "danger" : p.kind === "deposit" ? "gold" : "accent"}>{PAYMENT_KIND_LABEL[p.kind]}</Badge>
                    </Td>
                    <Td>{PAYMENT_METHOD_LABEL[p.method]}</Td>
                    <Td className="text-muted">{p.reference ?? "—"}</Td>
                    <Td className="text-muted">{p.received_by ?? "—"}</Td>
                    <Td className={p.kind === "refund" ? "num text-right font-medium text-danger" : "num text-right font-medium"}>
                      {p.kind === "refund" ? "−" : ""}
                      {peso(p.amount)}
                    </Td>
                    {ctx.role === "owner" ? (
                      <Td className="text-right">
                        <ActionButton action={voidPaymentAction} fields={{ id: p.id }} variant="ghost" confirm="Void this payment? This cannot be undone.">
                          Void
                        </ActionButton>
                      </Td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={page}
              pages={pages}
              hrefFor={(n) => {
                const x = new URLSearchParams(qs);
                x.set("page", String(n));
                return `/dashboard/transactions?${x}`;
              }}
            />
          </>
        ) : (
          <EmptyState
            icon={<Wallet />}
            title="No transactions in this period"
            description="Payments recorded on repair orders appear here."
            action={
              <LinkButton href="/dashboard/transactions/new" size="sm">
                Record a payment
              </LinkButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
