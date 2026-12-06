import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateCustomerAction } from "@/actions/customers";
import { CustomerForm } from "@/components/customer-form";
import { PageHeader } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

export const metadata: Metadata = { title: "Edit Customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireTenant(["owner", "staff"]);
  const c = await tenantTx(ctx.businessId, (d) =>
    d.one<{ full_name: string; phone: string | null; email: string | null; address: string | null; notes: string | null }>(
      `select full_name, phone, email, address, notes from customers where id = $1 and business_id = $2`,
      [id, ctx.businessId],
    ),
  );
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={`Edit ${c.full_name}`} back={{ href: `/dashboard/customers/${id}`, label: c.full_name }} />
      <CustomerForm action={updateCustomerAction.bind(null, id)} defaults={c} cancelHref={`/dashboard/customers/${id}`} submitLabel="Save changes" />
    </div>
  );
}
