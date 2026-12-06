import { CreditCard } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { reviewPaymentAction } from "@/actions/admin";
import { Field, Form, SubmitButton } from "@/components/form";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDateTime, peso } from "@/lib/format";

export const metadata: Metadata = { title: "Payments" };

type Row = {
  id: string;
  business_id: string;
  business: string;
  plan: string;
  billing_cycle: string;
  amount: number;
  expected: number;
  reference_number: string;
  payer_name: string | null;
  payer_number: string | null;
  status: string;
  created_at: Date;
  reviewed_at: Date | null;
  reviewer: string | null;
  review_note: string | null;
};

export default async function AdminPaymentsPage() {
  await requireSuperAdmin();
  const rows = await db.q<Row>(
    `select sp.id, sp.business_id, b.name as business, p.name as plan, sp.billing_cycle, sp.amount::float8 as amount,
            (case when sp.billing_cycle = 'annual' then p.price_annual else p.price_monthly end)::float8 as expected,
            sp.reference_number, sp.payer_name, sp.payer_number, sp.status, sp.created_at, sp.reviewed_at, u.full_name as reviewer, sp.review_note
       from subscription_payments sp
       join businesses b on b.id = sp.business_id
       join subscription_plans p on p.id = sp.plan_id
       left join users u on u.id = sp.reviewed_by
      order by (sp.status = 'pending') desc, sp.created_at desc limit 300`,
  );
  const pending = rows.filter((r) => r.status === "pending");
  const reviewed = rows.filter((r) => r.status !== "pending");

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description="Verify manual GCash payments against your GCash transaction history before approving." />
      <Card>
        <CardHeader title={`Pending verification (${pending.length})`} />
        {pending.length ? (
          <ul className="divide-y divide-border">
            {pending.map((p) => (
              <li key={p.id} className="grid gap-4 px-5 py-4 lg:grid-cols-[1fr_auto]">
                <div className="text-[13px]">
                  <p className="text-sm font-medium text-fg">
                    <Link href={`/admin/businesses/${p.business_id}`} className="hover:underline">
                      {p.business}
                    </Link>{" "}
                    · {p.plan} ({p.billing_cycle})
                  </p>
                  <p className="mt-1">
                    <span className="num text-base font-semibold text-fg">{peso(p.amount)}</span>
                    {Math.abs(p.amount - p.expected) > 0.01 ? <Badge tone="danger" className="ml-2">expected {peso(p.expected)}</Badge> : null}
                  </p>
                  <p className="mt-1 text-muted">
                    Ref <span className="font-mono text-fg">{p.reference_number}</span> · {p.payer_name} · {p.payer_number}
                  </p>
                  <p className="text-xs text-muted">Submitted {fmtDateTime(p.created_at)}</p>
                </div>
                <Form action={reviewPaymentAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <Field name="note" placeholder="Note (optional)" className="w-48" />
                  <SubmitButton name="decision" value="approve" size="md">
                    Approve
                  </SubmitButton>
                  <SubmitButton name="decision" value="reject" variant="outline" size="md">
                    Reject
                  </SubmitButton>
                </Form>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<CreditCard />} title="Nothing to verify" description="New GCash submissions will appear here." />
        )}
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title="Reviewed" />
        {reviewed.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Business</Th>
                <Th>Plan</Th>
                <Th>Reference</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
                <Th>Reviewed</Th>
              </tr>
            </thead>
            <tbody>
              {reviewed.map((p) => (
                <tr key={p.id}>
                  <Td>{p.business}</Td>
                  <Td>
                    {p.plan} ({p.billing_cycle})
                  </Td>
                  <Td className="font-mono text-xs">{p.reference_number}</Td>
                  <Td className="num text-right">{peso(p.amount)}</Td>
                  <Td>
                    <Badge tone={p.status === "approved" ? "accent" : "danger"}>{p.status}</Badge>
                    {p.review_note ? <p className="mt-0.5 text-xs text-muted">{p.review_note}</p> : null}
                  </Td>
                  <Td className="text-xs text-muted">
                    {fmtDateTime(p.reviewed_at)}
                    {p.reviewer ? ` · ${p.reviewer}` : ""}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-5 py-8 text-center text-[13px] text-muted">No reviewed payments yet.</p>
        )}
      </Card>
    </div>
  );
}
