import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminSetSubscriptionAction, setBusinessStatusAction } from "@/actions/admin";
import { Field, Form, SelectField, SubmitButton } from "@/components/form";
import { Badge, Card, CardHeader, Detail, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDate, fmtDateTime, peso } from "@/lib/format";

export const metadata: Metadata = { title: "Business" };

export default async function AdminBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const b = await db.one<{
    id: string;
    name: string;
    slug: string;
    owner_name: string;
    email: string | null;
    contact_number: string | null;
    address: string | null;
    category: string | null;
    status: string;
    suspended_reason: string | null;
    is_demo: boolean;
    created_at: Date;
    plan_code: string | null;
    plan: string | null;
    sub_status: string | null;
    billing_cycle: string | null;
    trial_ends_at: Date | null;
    current_period_end: Date | null;
  }>(
    `select b.*, p.code as plan_code, p.name as plan, s.status as sub_status, s.billing_cycle, s.trial_ends_at, s.current_period_end
       from businesses b left join subscriptions s on s.business_id = b.id left join subscription_plans p on p.id = s.plan_id
      where b.id = $1`,
    [id],
  );
  if (!b) notFound();
  const [members, stats, payments] = await Promise.all([
    db.q<{ id: string; full_name: string; email: string; role: Role; is_active: boolean; last_login_at: Date | null }>(
      `select u.id, u.full_name, u.email, m.role, m.is_active, u.last_login_at from business_members m join users u on u.id = m.user_id
        where m.business_id = $1 order by (m.role = 'owner') desc, u.full_name`,
      [id],
    ),
    db.one<{ orders: number; customers: number; collected: number; orders30: number }>(
      `select (select count(*) from repair_orders where business_id = $1)::int as orders,
              (select count(*) from repair_orders where business_id = $1 and created_at > now() - interval '30 days')::int as orders30,
              (select count(*) from customers where business_id = $1)::int as customers,
              (select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) from payments where business_id = $1)::float8 as collected`,
      [id],
    ),
    db.q<{ id: string; amount: number; reference_number: string; status: string; created_at: Date; billing_cycle: string; plan: string }>(
      `select sp.id, sp.amount::float8 as amount, sp.reference_number, sp.status, sp.created_at, sp.billing_cycle, p.name as plan
         from subscription_payments sp join subscription_plans p on p.id = sp.plan_id where sp.business_id = $1 order by sp.created_at desc limit 20`,
      [id],
    ),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader
        back={{ href: "/admin/businesses", label: "Businesses" }}
        title={
          <span className="flex items-center gap-3">
            {b.name}
            <Badge tone={b.status === "active" ? "accent" : "danger"}>{b.status}</Badge>
            {b.is_demo ? <Badge tone="gold">demo</Badge> : null}
          </span>
        }
        description={`/shop/${b.slug} · registered ${fmtDate(b.created_at)}`}
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Repair orders" value={stats?.orders ?? 0} hint={`${stats?.orders30 ?? 0} in last 30 days`} />
        <StatCard label="Customers" value={stats?.customers ?? 0} />
        <StatCard label="Payments recorded" value={peso(stats?.collected ?? 0)} />
        <StatCard label="Team members" value={members.filter((m) => m.is_active).length} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Profile" />
          <dl className="space-y-3 p-5">
            <Detail label="Owner">{b.owner_name}</Detail>
            <Detail label="Email">{b.email ?? "—"}</Detail>
            <Detail label="Contact">{b.contact_number ?? "—"}</Detail>
            <Detail label="Address">{b.address ?? "—"}</Detail>
            <Detail label="Category">{b.category ?? "—"}</Detail>
          </dl>
          <Form action={setBusinessStatusAction} className="space-y-3 border-t border-border p-5">
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="status" value={b.status === "active" ? "suspended" : "active"} />
            {b.status === "active" ? <Field name="reason" label="Suspension reason (shown to the shop)" /> : <p className="text-[13px] text-muted">Reason: {b.suspended_reason ?? "—"}</p>}
            <SubmitButton variant={b.status === "active" ? "danger" : "primary"} size="sm">
              {b.status === "active" ? "Suspend business" : "Reactivate business"}
            </SubmitButton>
          </Form>
        </Card>

        <Card>
          <CardHeader
            title="Subscription"
            description={
              b.plan
                ? `${b.plan} · ${b.sub_status}${b.sub_status === "trialing" ? ` until ${fmtDate(b.trial_ends_at)}` : b.current_period_end ? ` until ${fmtDate(b.current_period_end)}` : ""}`
                : "No subscription"
            }
          />
          <Form action={adminSetSubscriptionAction} className="space-y-4 p-5">
            <input type="hidden" name="business_id" value={b.id} />
            <SelectField
              name="plan_code"
              label="Plan"
              defaultValue={b.plan_code ?? "professional"}
              options={[
                { value: "starter", label: "Starter" },
                { value: "professional", label: "Professional" },
                { value: "business", label: "Business" },
              ]}
            />
            <SelectField
              name="status"
              label="Status"
              defaultValue={b.sub_status === "trialing" ? "trialing" : "active"}
              options={[
                { value: "active", label: "Active (paid)" },
                { value: "trialing", label: "Trial" },
                { value: "cancelled", label: "Cancelled" },
              ]}
            />
            <Field name="days" type="number" min={0} max={3660} label="Length from today (days)" defaultValue={30} />
            <SubmitButton size="sm" variant="secondary">
              Apply manual change
            </SubmitButton>
            <p className="text-xs text-muted">Use for support cases. Regular payments should go through Payments → Approve.</p>
          </Form>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Team" />
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <li key={m.id} className="px-5 py-3 text-[13px]">
                <p className="font-medium text-fg">
                  {m.full_name} <span className="text-xs font-normal text-muted">· {ROLE_LABEL[m.role]}</span>
                  {!m.is_active ? <Badge className="ml-2">inactive</Badge> : null}
                </p>
                <p className="text-xs text-muted">
                  {m.email} · last login {m.last_login_at ? fmtDateTime(m.last_login_at) : "never"}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Subscription payments" />
        {payments.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Plan</Th>
                <Th>Reference</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <Td className="text-muted">{fmtDateTime(p.created_at)}</Td>
                  <Td>
                    {p.plan} ({p.billing_cycle})
                  </Td>
                  <Td className="font-mono text-xs">{p.reference_number}</Td>
                  <Td className="num text-right">{peso(p.amount)}</Td>
                  <Td>
                    <Badge tone={p.status === "approved" ? "accent" : p.status === "rejected" ? "danger" : "gold"}>{p.status}</Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="px-5 py-8 text-center text-[13px] text-muted">No payments submitted.</p>
        )}
      </Card>
    </div>
  );
}
