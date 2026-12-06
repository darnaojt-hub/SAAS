import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateRepairAction } from "@/actions/repairs";
import { RepairForm, type RepairDefaults } from "@/components/repair-form";
import { PageHeader } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";

export const metadata: Metadata = { title: "Edit Repair Order" };

export default async function EditRepairPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireTenant(["owner", "staff"]);
  const data = await tenantTx(ctx.businessId, async (d) => {
    const order = await d.one<RepairDefaults & { ticket_number: string }>(
      `select ticket_number, device_category, device_brand, device_model, serial_imei, reported_issue, physical_condition, accessories,
              initial_diagnosis, technician_id, priority, estimated_cost, final_cost, estimated_completion, warranty_days,
              internal_notes, customer_notes
         from repair_orders where id = $1 and business_id = $2`,
      [id, ctx.businessId],
    );
    const technicians = await d.q<{ id: string; full_name: string }>(
      `select u.id, u.full_name from business_members m join users u on u.id = m.user_id
        where m.business_id = $1 and m.is_active order by (m.role = 'technician') desc, u.full_name`,
      [ctx.businessId],
    );
    return { order, technicians };
  });
  if (!data.order) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Edit ${data.order.ticket_number}`} back={{ href: `/dashboard/repairs/${id}`, label: data.order.ticket_number }} />
      <RepairForm
        action={updateRepairAction.bind(null, id)}
        mode="edit"
        defaults={data.order}
        technicians={data.technicians}
        defaultWarrantyDays={data.order.warranty_days ?? 0}
        cancelHref={`/dashboard/repairs/${id}`}
      />
    </div>
  );
}
