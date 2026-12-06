import { Check } from "lucide-react";
import type { Metadata } from "next";
import { submitSubscriptionPaymentAction } from "@/actions/workspace";
import { Field, Form, FormError, SelectField, SubmitButton } from "@/components/form";
import { Alert, Badge, Card, CardHeader, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { db, tenantTx } from "@/lib/db";
import { ordersThisMonth } from "@/lib/entitlements";
import { fmtDate, fmtDateTime, peso } from "@/lib/format";
import { PLAN_FEATURE_ROWS, getPlans, getSystemSettings } from "@/lib/plans";
import { requireTenant } from "@/lib/tenant";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Subscription" };

export default async function SubscriptionPage() {
  const ctx = await requireTenant(["owner"]);
  const [plans, settings] = await Promise.all([getPlans(), getSystemSettings()]);
  const data = await tenantTx(ctx.businessId, async (d) => {
    const used = await ordersThisMonth(d, ctx.businessId);
    const members = await d.one<{ n: number }>(`select count(*)::int as n from business_members where business_id = $1 and is_active`, [ctx.businessId]);
    const history = await d.q<{ id: string; plan_id: string; billing_cycle: string; amount: number; reference_number: string; status: string; created_at: Date; review_note: string | null }>(
      `select id, plan_id, billing_cycle, amount::float8 as amount, reference_number, status, created_at, review_note
         from subscription_payments where business_id = $1 order by created_at desc limit 24`,
      [ctx.businessId],
    );
    return { used, members: members?.n ?? 0, history };
  });
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? "Plan";
  const pending = data.history.find((h) => h.status === "pending");
  const e = ctx.ent;
  const gcashNumber = settings.gcash_number;
  const statusTone = e.status === "active" ? "accent" : e.status === "trialing" ? "gold" : "danger";
  const statusLabel = { active: "Active", trialing: "Free trial", expired: "Expired", cancelled: "Cancelled", none: "No plan" }[e.status];
  const isDemo = ctx.business.is_demo;

  return (
    <div className="space-y-6">
      <PageHeader title="Subscription" description="Plans, usage and payments." />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Current plan"
          value={
            <span className="flex items-center gap-2">
              {e.planName} <Badge tone={statusTone}>{statusLabel}</Badge>
            </span>
          }
          hint={e.status === "trialing" ? "Professional features during trial" : e.billingCycle === "annual" ? "Billed annually" : "Billed monthly"}
        />
        <StatCard
          label={e.status === "trialing" ? "Trial ends" : "Renews / expires"}
          value={e.status === "trialing" ? fmtDate(e.trialEndsAt) : fmtDate(e.periodEnd)}
          hint={e.daysLeft !== null ? `${e.daysLeft} day${e.daysLeft === 1 ? "" : "s"} left` : undefined}
          tone={e.daysLeft !== null && e.daysLeft <= 3 ? "danger" : undefined}
        />
        <StatCard label="Repair orders this month" value={e.maxOrdersPerMonth ? `${data.used} / ${e.maxOrdersPerMonth}` : data.used} hint={e.maxOrdersPerMonth ? undefined : "Unlimited (fair use)"} />
        <StatCard label="User accounts" value={`${data.members} / ${e.maxUsers}`} />
      </div>

      {e.readOnly ? (
        <Alert tone="danger" title="Your subscription has expired">
          Your records are safe and viewable. Submit a payment below to restore full access.
        </Alert>
      ) : null}
      {pending ? (
        <Alert tone="gold" title="Payment under review">
          We received your GCash payment ({peso(pending.amount)}, ref {pending.reference_number}) for {planName(pending.plan_id)}. Your plan updates once it&apos;s
          verified.
        </Alert>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        {plans.map((p) => {
          const current = p.code === e.planCode && e.status === "active";
          return (
            <Card key={p.code} className={cn("flex flex-col p-5", p.code === "professional" && "border-gold/40")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-fg">{p.name}</p>
                {current ? <Badge tone="accent">Current</Badge> : null}
              </div>
              <p className="mt-1 text-[13px] text-muted">{p.description}</p>
              <p className="mt-4">
                <span className="num text-2xl font-semibold text-fg">{peso(p.price_monthly, true)}</span>
                <span className="text-[13px] text-muted">/month</span>
              </p>
              <p className="text-xs text-muted">or {peso(p.price_annual, true)}/year</p>
              <ul className="mt-4 space-y-1.5 text-[13px]">
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  {p.max_orders_per_month ? `${p.max_orders_per_month} repair orders / month` : "Unlimited repair orders"}
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  {p.max_users === 1 ? "1 user account" : `Up to ${p.max_users} user accounts`}
                </li>
                {PLAN_FEATURE_ROWS.filter((r) => p.features.includes(r.key)).map((r) => (
                  <li key={r.key} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>
                      {r.label}
                      {!r.available ? <span className="ml-1 text-[10px] uppercase text-muted">soon</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Pay with GCash" description="Choose a plan, send the payment, then submit the reference number." />
          <div className="space-y-4 p-5">
            {gcashNumber ? (
              <div className="rounded-lg border border-accent/25 bg-accent/5 p-4 text-[13px]">
                <p className="text-muted">Send your payment to</p>
                <p className="num mt-1 text-lg font-semibold text-fg">{gcashNumber}</p>
                {settings.gcash_name ? <p className="text-muted">{settings.gcash_name}</p> : null}
              </div>
            ) : (
              <Alert tone="warn" title="GCash details not set yet">
                The platform administrator hasn&apos;t published the GCash number yet. Please contact support before paying.
              </Alert>
            )}
            {isDemo ? (
              <p className="text-[13px] text-muted">Payments are disabled in the demo workspace.</p>
            ) : pending ? (
              <p className="text-[13px] text-muted">You can submit another payment after the current one is reviewed.</p>
            ) : (
              <Form action={submitSubscriptionPaymentAction} className="space-y-4">
                <FormError />
                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    name="plan_code"
                    label="Plan"
                    defaultValue={e.planCode !== "none" ? e.planCode : "professional"}
                    options={plans.map((p) => ({ value: p.code, label: `${p.name} — ${peso(p.price_monthly, true)}/mo` }))}
                  />
                  <SelectField
                    name="billing_cycle"
                    label="Billing"
                    options={[
                      { value: "monthly", label: "Monthly" },
                      { value: "annual", label: "Annual (2 months free)" },
                    ]}
                  />
                  <Field name="reference_number" label="GCash reference number" placeholder="e.g. 1012 345 678901" required />
                  <Field name="payer_name" label="GCash account name" required />
                  <Field name="payer_number" label="GCash mobile number" inputMode="tel" required className="sm:col-span-2" />
                </div>
                <SubmitButton className="w-full" disabled={!gcashNumber}>
                  Submit payment for verification
                </SubmitButton>
                <p className="text-xs text-muted">
                  Plans are activated only after our team verifies the payment — never automatically from this form. Upgrades start immediately on
                  approval; renewals extend your current period.
                </p>
              </Form>
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Payment history" />
          {data.history.length ? (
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
                {data.history.map((h) => (
                  <tr key={h.id}>
                    <Td className="whitespace-nowrap text-muted">{fmtDateTime(h.created_at)}</Td>
                    <Td>
                      {planName(h.plan_id)} <span className="text-xs text-muted">({h.billing_cycle})</span>
                    </Td>
                    <Td className="font-mono text-xs">{h.reference_number}</Td>
                    <Td className="num text-right">{peso(h.amount)}</Td>
                    <Td>
                      <Badge tone={h.status === "approved" ? "accent" : h.status === "rejected" ? "danger" : "gold"}>{h.status}</Badge>
                      {h.review_note ? <p className="mt-1 text-xs text-muted">{h.review_note}</p> : null}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="px-5 py-8 text-center text-[13px] text-muted">No payments yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
