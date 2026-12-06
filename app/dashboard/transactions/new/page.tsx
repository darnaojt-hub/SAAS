import type { Metadata } from "next";
import { recordPaymentAction } from "@/actions/payments";
import { Field, Form, FormError, SelectField, SubmitButton } from "@/components/form";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { peso } from "@/lib/format";
import { BALANCE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { requireTenant } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Record Payment" };

export default async function NewPaymentPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner", "staff"]);
  const preselect = str((await searchParams).order);
  const orders = await tenantTx(ctx.businessId, (d) =>
    d.q<{ id: string; ticket_number: string; device: string; customer: string; balance: number }>(
      `select r.id, r.ticket_number, r.device_brand || ' ' || r.device_model as device, c.full_name as customer, ${BALANCE_EXPR}::float8 as balance
         from repair_orders r join customers c on c.id = r.customer_id ${PAID_LATERAL}
        where r.business_id = $1 and r.archived_at is null and r.status not in ('cancelled')
          and (${BALANCE_EXPR} > 0 or r.status not in ('released', 'unrepairable'))
        order by (${BALANCE_EXPR} > 0) desc, r.received_at desc
        limit 300`,
      [ctx.businessId],
    ),
  );

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Record Payment" description="Deposits and payments are added to the repair's running balance." back={{ href: "/dashboard/transactions", label: "Transactions" }} />
      {orders.length ? (
        <Form action={recordPaymentAction} className="card space-y-4 p-6">
          <input type="hidden" name="redirect_to" value="transactions" />
          <FormError />
          <SelectField
            name="repair_order_id"
            label="Repair order"
            required
            placeholder="Choose a repair order"
            defaultValue={orders.some((o) => o.id === preselect) ? preselect : ""}
            options={orders.map((o) => ({
              value: o.id,
              label: `${o.ticket_number} · ${o.customer} · ${o.device}${o.balance > 0 ? ` · balance ${peso(o.balance)}` : ""}`,
            }))}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              name="kind"
              label="Type"
              options={[
                { value: "payment", label: "Payment" },
                { value: "deposit", label: "Deposit" },
                { value: "refund", label: "Refund" },
              ]}
            />
            <SelectField name="method" label="Method" options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
            <Field name="amount" type="number" step="0.01" min={0} inputMode="decimal" label="Amount (₱)" required />
            <Field name="reference" label="Reference number" placeholder="For GCash, Maya or bank" />
          </div>
          <Field name="notes" label="Notes" />
          <div className="flex justify-end border-t border-border pt-4">
            <SubmitButton>Record payment</SubmitButton>
          </div>
        </Form>
      ) : (
        <div className="card">
          <EmptyState
            title="No open repair orders"
            description="Payments are recorded against a repair order. Create one first."
            action={<LinkButton href="/dashboard/repairs/new">New Repair Order</LinkButton>}
          />
        </div>
      )}
    </div>
  );
}
