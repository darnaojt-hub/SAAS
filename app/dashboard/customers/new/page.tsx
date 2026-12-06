import type { Metadata } from "next";
import { createCustomerAction } from "@/actions/customers";
import { CustomerForm } from "@/components/customer-form";
import { Alert, PageHeader } from "@/components/ui";
import { requireTenant } from "@/lib/tenant";

export const metadata: Metadata = { title: "Add Customer" };

export default async function NewCustomerPage() {
  const ctx = await requireTenant(["owner", "staff"]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Add Customer" back={{ href: "/dashboard/customers", label: "Customers" }} />
      {ctx.ent.readOnly ? (
        <Alert tone="danger" title="Your subscription has expired">Renew your plan to add new customers.</Alert>
      ) : (
        <CustomerForm action={createCustomerAction} cancelHref="/dashboard/customers" submitLabel="Save customer" showThen />
      )}
    </div>
  );
}
