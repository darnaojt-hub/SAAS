import { Receipt } from "lucide-react";
import type { Metadata } from "next";
import { addExpenseAction, deleteExpenseAction } from "@/actions/payments";
import { RangeFilter } from "@/components/filters";
import { ActionButton, Field, Form, SelectField, SubmitButton } from "@/components/form";
import { Card, CardHeader, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { UpgradeCard } from "@/components/upgrade";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { hasFeature } from "@/lib/entitlements";
import { fmtDate, manilaToday, peso } from "@/lib/format";
import { parseRange } from "@/lib/range";
import { requireTenant } from "@/lib/tenant";
import type { SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner"]);
  if (!ctx.ent.features.includes("finance")) {
    return (
      <div>
        <PageHeader title="Expenses" />
        <UpgradeCard feature="Expense tracking" isOwner />
      </div>
    );
  }
  const range = parseRange(await searchParams, "month");
  const data = await tenantTx(ctx.businessId, async (d) => {
    const rows = await d.q<{ id: string; category: string; description: string | null; amount: number; spent_on: string; author: string | null }>(
      `select e.id, e.category, e.description, e.amount::float8 as amount, e.spent_on, u.full_name as author
         from expenses e left join users u on u.id = e.created_by
        where e.business_id = $1 and e.spent_on between $2::date and $3::date
        order by e.spent_on desc, e.created_at desc limit 500`,
      [ctx.businessId, range.from, range.to],
    );
    const byCat = await d.q<{ category: string; amount: number }>(
      `select category, sum(amount)::float8 as amount from expenses
        where business_id = $1 and spent_on between $2::date and $3::date group by category order by amount desc`,
      [ctx.businessId, range.from, range.to],
    );
    return { rows, byCat };
  });
  const total = data.rows.reduce((a, r) => a + r.amount, 0);
  const canWrite = hasFeature(ctx.ent, "finance");

  return (
    <div>
      <PageHeader
        title="Expenses"
        description="Track rent, utilities, parts and other business costs."
        actions={
          <a href={`/api/export/expenses?range=custom&from=${range.from}&to=${range.to}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-fg hover:bg-bg2">
            Export CSV
          </a>
        }
      />
      <div className="mb-4">
        <RangeFilter value={range.key} from={range.from} to={range.to} />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total expenses" value={peso(total)} hint={range.label} tone="danger" />
        {data.byCat.slice(0, 3).map((c) => (
          <StatCard key={c.category} label={c.category} value={peso(c.amount)} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          {data.rows.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Category</Th>
                  <Th>Description</Th>
                  <Th>Added by</Th>
                  <Th className="text-right">Amount</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((e) => (
                  <tr key={e.id} className="hover:bg-bg2/50">
                    <Td className="whitespace-nowrap text-muted">{fmtDate(e.spent_on)}</Td>
                    <Td>{e.category}</Td>
                    <Td className="text-muted">{e.description ?? "—"}</Td>
                    <Td className="text-muted">{e.author ?? "—"}</Td>
                    <Td className="num text-right font-medium">{peso(e.amount)}</Td>
                    <Td className="text-right">
                      <ActionButton action={deleteExpenseAction} fields={{ id: e.id }} variant="ghost" confirm="Delete this expense?">
                        Delete
                      </ActionButton>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState icon={<Receipt />} title="No expenses in this period" description="Add your first expense using the form." />
          )}
        </Card>
        <Card>
          <CardHeader title="Add expense" />
          {canWrite ? (
            <Form action={addExpenseAction} className="space-y-4 p-5" resetOnSuccess>
              <SelectField name="category" label="Category" options={EXPENSE_CATEGORIES} />
              <Field name="amount" type="number" step="0.01" min={0} inputMode="decimal" label="Amount (₱)" required />
              <Field name="spent_on" type="date" label="Date" defaultValue={manilaToday()} required />
              <Field name="description" label="Description" placeholder="e.g. December stall rent" />
              <SubmitButton className="w-full">Add expense</SubmitButton>
            </Form>
          ) : (
            <p className="p-5 text-[13px] text-muted">Renew your subscription to add expenses.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
