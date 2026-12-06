import type { Metadata } from "next";
import { updatePlanAction } from "@/actions/admin";
import { Checkbox, Field, Form, FormError, SubmitButton } from "@/components/form";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";

export const metadata: Metadata = { title: "Pricing Plans" };

export default async function AdminPlansPage() {
  await requireSuperAdmin();
  const plans = await db.q<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    price_monthly: number;
    price_annual: number;
    max_users: number;
    max_orders_per_month: number | null;
    is_active: boolean;
    subscribers: number;
  }>(
    `select p.id, p.code, p.name, p.description, p.price_monthly::float8 as price_monthly, p.price_annual::float8 as price_annual,
            p.max_users, p.max_orders_per_month, p.is_active,
            (select count(*) from subscriptions s join businesses b on b.id = s.business_id where s.plan_id = p.id and not b.is_demo)::int as subscribers
       from subscription_plans p order by p.sort_order`,
  );
  return (
    <div>
      <PageHeader title="Pricing Plans" description="Changes apply to the landing page, plan limits and new payments immediately." />
      <div className="grid gap-4 xl:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.id}>
            <CardHeader title={`${p.name}`} description={`code: ${p.code} · ${p.subscribers} subscriber${p.subscribers === 1 ? "" : "s"}`} />
            <Form action={updatePlanAction} className="space-y-3 p-5">
              <FormError />
              <input type="hidden" name="id" value={p.id} />
              <Field name="name" label="Name" defaultValue={p.name} />
              <Field name="description" label="Description" defaultValue={p.description ?? ""} />
              <div className="grid grid-cols-2 gap-3">
                <Field name="price_monthly" type="number" step="0.01" label="Monthly (₱)" defaultValue={p.price_monthly} />
                <Field name="price_annual" type="number" step="0.01" label="Annual (₱)" defaultValue={p.price_annual} />
                <Field name="max_users" type="number" label="Max users" defaultValue={p.max_users} />
                <Field name="max_orders_per_month" type="number" label="Orders / month" hint="Blank = unlimited" defaultValue={p.max_orders_per_month ?? ""} />
              </div>
              <Checkbox name="is_active" label="Available for purchase" defaultChecked={p.is_active} />
              <SubmitButton size="sm" className="w-full">
                Save plan
              </SubmitButton>
            </Form>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">Feature flags per plan are defined in the database migration and enforced on the server.</p>
    </div>
  );
}
