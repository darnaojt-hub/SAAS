"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import type { Db } from "@/lib/db";
import { tenantTx } from "@/lib/db";
import { assertWritable } from "@/lib/entitlements";
import { tenantAction } from "@/lib/tenant";
import { customerSchema, formObject, uuid } from "@/lib/validation";

async function findDuplicate(d: Db, businessId: string, phone?: string, email?: string, exceptId?: string) {
  if (!phone && !email) return null;
  return d.one<{ id: string; full_name: string }>(
    `select id, full_name from customers
      where business_id = $1 and archived_at is null and ($4::uuid is null or id <> $4)
        and (($2::text is not null and regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = $2)
          or ($3::text is not null and lower(email) = $3))
      limit 1`,
    [businessId, phone ? phone.replace(/\D/g, "") : null, email ?? null, exceptId ?? null],
  );
}

export const createCustomerAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner", "staff"]);
  const o = formObject(fd);
  const v = customerSchema.parse(o);
  if (!v.phone && !v.email) throw new AppError("Add a contact number or email so you can reach the customer.", "phone");
  const id = await tenantTx(ctx.businessId, async (d) => {
    assertWritable(ctx.ent);
    const dup = await findDuplicate(d, ctx.businessId, v.phone, v.email);
    if (dup) throw new AppError(`This contact already belongs to ${dup.full_name}. Open their profile instead.`, v.phone ? "phone" : "email");
    const c = await d.one<{ id: string }>(
      `insert into customers (business_id, full_name, phone, email, address, notes) values ($1, $2, $3, $4, $5, $6) returning id`,
      [ctx.businessId, v.full_name, v.phone ?? null, v.email ?? null, v.address ?? null, v.notes ?? null],
    );
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "customer.created", entityType: "customer", entityId: c!.id });
    return c!.id;
  });
  revalidatePath("/dashboard/customers");
  redirect(o.then === "repair" ? `/dashboard/repairs/new?customer=${id}` : `/dashboard/customers/${id}?toast=customer`);
});

export const updateCustomerAction = safeAction(async (id: string, _prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner", "staff"]);
  uuid.parse(id);
  const v = customerSchema.parse(formObject(fd));
  if (!v.phone && !v.email) throw new AppError("Add a contact number or email.", "phone");
  await tenantTx(ctx.businessId, async (d) => {
    const dup = await findDuplicate(d, ctx.businessId, v.phone, v.email, id);
    if (dup) throw new AppError(`This contact already belongs to ${dup.full_name}.`, v.phone ? "phone" : "email");
    const r = await d.one(
      `update customers set full_name = $3, phone = $4, email = $5, address = $6, notes = $7 where id = $1 and business_id = $2 returning id`,
      [id, ctx.businessId, v.full_name, v.phone ?? null, v.email ?? null, v.address ?? null, v.notes ?? null],
    );
    if (!r) throw new AppError("Customer not found.");
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "customer.updated", entityType: "customer", entityId: id });
  });
  revalidatePath("/dashboard/customers");
  redirect(`/dashboard/customers/${id}?toast=customer`);
});

export const archiveCustomerAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  const id = uuid.parse(fd.get("id"));
  const archive = fd.get("archive") === "1";
  await tenantTx(ctx.businessId, async (d) => {
    await d.q(`update customers set archived_at = case when $3::boolean then now() else null end where id = $1 and business_id = $2`, [
      id,
      ctx.businessId,
      archive,
    ]);
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: archive ? "customer.archived" : "customer.restored", entityType: "customer", entityId: id });
  });
  revalidatePath("/dashboard/customers");
  return { message: archive ? "Customer archived." : "Customer restored." };
});
