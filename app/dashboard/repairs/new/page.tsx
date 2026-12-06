import type { Metadata } from "next";
import { createRepairAction } from "@/actions/repairs";
import { RepairForm } from "@/components/repair-form";
import { Alert, LinkButton, PageHeader } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { ordersThisMonth } from "@/lib/entitlements";
import { requireTenant } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "New Repair Order" };

export default async function NewRepairPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner", "staff"]);
  const customerId = str((await searchParams).customer);
  const data = await tenantTx(ctx.businessId, async (d) => {
    const technicians = await d.q<{ id: string; full_name: string }>(
      `select u.id, u.full_name from business_members m join users u on u.id = m.user_id
        where m.business_id = $1 and m.is_active order by (m.role = 'technician') desc, u.full_name`,
      [ctx.businessId],
    );
    const customer = /^[0-9a-f-]{36}$/i.test(customerId)
      ? await d.one<{ id: string; full_name: string; phone: string | null; email: string | null }>(
          `select id, full_name, phone, email from customers where id = $1 and business_id = $2`,
          [customerId, ctx.businessId],
        )
      : null;
    const settings = await d.one<{ default_warranty_days: number }>(`select default_warranty_days from business_settings where business_id = $1`, [ctx.businessId]);
    const used = await ordersThisMonth(d, ctx.businessId);
    return { technicians, customer, warranty: settings?.default_warranty_days ?? 30, used };
  });

  const limit = ctx.ent.maxOrdersPerMonth;
  const blocked = ctx.ent.readOnly || (limit !== null && data.used >= limit);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New Repair Order" description="Log a device at the counter." back={{ href: "/dashboard/repairs", label: "Repair Orders" }} />
      {blocked ? (
        <div className="space-y-4">
          <Alert tone="danger" title={ctx.ent.readOnly ? "Your subscription has expired" : "Monthly limit reached"}>
            {ctx.ent.readOnly
              ? "Renew your plan to create new repair orders. Existing records are still available."
              : `You've used ${data.used} of ${limit} repair orders this month on the ${ctx.ent.planName} plan.`}
          </Alert>
          {ctx.role === "owner" ? <LinkButton href="/dashboard/subscription">View plans</LinkButton> : null}
        </div>
      ) : (
        <>
          {limit !== null ? (
            <p className="mb-4 text-xs text-muted">
              {data.used} of {limit} repair orders used this month.
            </p>
          ) : null}
          <RepairForm
            action={createRepairAction}
            mode="create"
            technicians={data.technicians}
            customer={data.customer}
            defaultWarrantyDays={data.warranty}
            cancelHref="/dashboard/repairs"
          />
        </>
      )}
    </div>
  );
}
