import { Download, Plus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ParamSelect, SearchBox } from "@/components/filters";
import { Card, EmptyState, LinkButton, PageHeader, Pagination, Table, Td, Th } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { fmtDate, peso } from "@/lib/format";
import { BALANCE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { requireTenant } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers" };
const PAGE_SIZE = 25;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner", "staff"]);
  const sp = await searchParams;
  const q = str(sp.q).slice(0, 100);
  const filter = str(sp.filter);
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const params: unknown[] = [ctx.businessId];
  const where = ["c.business_id = $1", filter === "archived" ? "c.archived_at is not null" : "c.archived_at is null"];
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    const p = `$${params.length}`;
    const digits = q.replace(/\D/g, "");
    let phone = "";
    if (digits.length >= 4) {
      params.push(`%${digits}%`);
      phone = ` or regexp_replace(coalesce(c.phone,''), '\\D', '', 'g') like $${params.length}`;
    }
    where.push(`(c.full_name ilike ${p} or c.email ilike ${p}${phone})`);
  }
  const having = filter === "balance" ? "having coalesce(sum(st.balance), 0) > 0" : "";

  const data = await tenantTx(ctx.businessId, async (d) => {
    const base = `
      from customers c
      left join lateral (
        select r.id, ${BALANCE_EXPR} as balance, pay.paid, r.received_at
          from repair_orders r ${PAID_LATERAL}
         where r.customer_id = c.id and r.archived_at is null
      ) st on true
      where ${where.join(" and ")}
      group by c.id ${having}`;
    const total = await d.one<{ n: number }>(`select count(*)::int as n from (select c.id ${base}) x`, params);
    const rows = await d.q<{
      id: string;
      full_name: string;
      phone: string | null;
      email: string | null;
      repairs: number;
      total_paid: number;
      balance: number;
      last_visit: Date | null;
    }>(
      `select c.id, c.full_name, c.phone, c.email, count(st.id)::int as repairs,
              coalesce(sum(st.paid), 0)::float8 as total_paid, coalesce(sum(st.balance), 0)::float8 as balance,
              max(st.received_at) as last_visit
       ${base}
       order by max(st.received_at) desc nulls last, c.created_at desc
       limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
      params,
    );
    return { rows, total: total?.n ?? 0 };
  });

  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (filter) qs.set("filter", filter);

  return (
    <div>
      <PageHeader
        title="Customers"
        description={`${data.total} customer${data.total === 1 ? "" : "s"}`}
        actions={
          <>
            <a href={`/api/export/customers?${qs}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-fg hover:bg-bg2">
              <Download className="h-4 w-4" /> CSV
            </a>
            <LinkButton href="/dashboard/customers/new">
              <Plus /> Add Customer
            </LinkButton>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Name, phone or email…" />
        <ParamSelect
          param="filter"
          label="Filter"
          allLabel="All customers"
          options={[
            { value: "balance", label: "With outstanding balance" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </div>
      <Card className="overflow-hidden">
        {data.rows.length ? (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Contact</Th>
                  <Th className="text-right">Repairs</Th>
                  <Th className="text-right">Total paid</Th>
                  <Th className="text-right">Outstanding</Th>
                  <Th>Last visit</Th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((c) => (
                  <tr key={c.id} className="group hover:bg-bg2/50">
                    <Td>
                      <Link href={`/dashboard/customers/${c.id}`} className="font-medium text-fg group-hover:underline">
                        {c.full_name}
                      </Link>
                    </Td>
                    <Td>
                      <p>{c.phone ?? "—"}</p>
                      <p className="text-xs text-muted">{c.email ?? ""}</p>
                    </Td>
                    <Td className="num text-right">{c.repairs}</Td>
                    <Td className="num text-right">{peso(c.total_paid)}</Td>
                    <Td className={c.balance > 0 ? "num text-right font-medium text-fg" : "num text-right text-muted"}>{peso(c.balance)}</Td>
                    <Td className="text-muted">{fmtDate(c.last_visit)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={page}
              pages={pages}
              hrefFor={(p) => {
                const x = new URLSearchParams(qs);
                x.set("page", String(p));
                return `/dashboard/customers?${x}`;
              }}
            />
          </>
        ) : (
          <EmptyState
            icon={<Users />}
            title={q || filter ? "No customers match" : "No customers yet"}
            description={q || filter ? "Try another search." : "Customers are added automatically when you create repair orders, or add one now."}
            action={
              !q && !filter ? (
                <LinkButton href="/dashboard/customers/new">
                  <Plus /> Add Customer
                </LinkButton>
              ) : null
            }
          />
        )}
      </Card>
    </div>
  );
}
