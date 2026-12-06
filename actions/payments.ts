"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { PAYMENT_KIND_LABEL } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { assertFeature } from "@/lib/entitlements";
import { peso } from "@/lib/format";
import { DUE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { tenantAction } from "@/lib/tenant";
import { expenseSchema, formObject, paymentSchema, uuid } from "@/lib/validation";

export const recordPaymentAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner", "staff"]);
  const o = formObject(fd);
  const v = paymentSchema.parse(o);
  if (v.kind === "sale") throw new AppError("Product sales will be recorded through inventory (coming soon).", "kind");
  const B = ctx.businessId;

  await tenantTx(B, async (d) => {
    const lock = await d.one(`select id from repair_orders where id = $1 and business_id = $2 for update`, [v.repair_order_id, B]);
    if (!lock) throw new AppError("Repair order not found.", "repair_order_id");
    const r = await d.one<{ customer_id: string; ticket_number: string; due: number; paid: number }>(
      `select r.customer_id, r.ticket_number, ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid
         from repair_orders r ${PAID_LATERAL} where r.id = $1`,
      [v.repair_order_id],
    );
    if (!r) throw new AppError("Repair order not found.");
    if (v.kind === "refund" && v.amount > r.paid + 0.001) {
      throw new AppError(`A refund can't be more than the ${peso(r.paid)} already paid.`, "amount");
    }
    if (v.kind !== "refund" && r.due > 0 && v.amount > r.due - r.paid + 0.001) {
      throw new AppError(`That's more than the remaining balance of ${peso(Math.max(r.due - r.paid, 0))}.`, "amount");
    }
    const p = await d.one<{ id: string }>(
      `insert into payments (business_id, repair_order_id, customer_id, kind, method, amount, reference, notes, received_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [B, v.repair_order_id, r.customer_id, v.kind, v.method, v.amount, v.reference ?? null, v.notes ?? null, ctx.user.id],
    );
    await audit(d, {
      businessId: B,
      actorId: ctx.user.id,
      action: `payment.${v.kind}`,
      entityType: "payment",
      entityId: p?.id ?? null,
      details: { ticket: r.ticket_number, amount: v.amount, method: v.method },
    });
  });

  revalidatePath("/dashboard", "layout");
  if (o.redirect_to === "transactions") redirect("/dashboard/transactions?toast=payment");
  return { message: `${PAYMENT_KIND_LABEL[v.kind]} of ${peso(v.amount)} recorded.` };
});

export const voidPaymentAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  const id = uuid.parse(fd.get("id"));
  await tenantTx(ctx.businessId, async (d) => {
    const p = await d.one<{ amount: number; kind: string; repair_order_id: string | null }>(
      `delete from payments where id = $1 and business_id = $2 returning amount, kind, repair_order_id`,
      [id, ctx.businessId],
    );
    if (!p) throw new AppError("Payment not found.");
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "payment.voided", entityType: "payment", entityId: id, details: p });
  });
  revalidatePath("/dashboard", "layout");
  return { message: "Payment voided." };
});

// ---------------------------------------------------------------------------
// Expenses (Professional and up)
// ---------------------------------------------------------------------------
export const addExpenseAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  assertFeature(ctx.ent, "finance", "Expense tracking");
  const v = expenseSchema.parse(formObject(fd));
  await tenantTx(ctx.businessId, async (d) => {
    const e = await d.one<{ id: string }>(
      `insert into expenses (business_id, category, description, amount, spent_on, created_by) values ($1, $2, $3, $4, $5, $6) returning id`,
      [ctx.businessId, v.category, v.description ?? null, v.amount, v.spent_on, ctx.user.id],
    );
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "expense.created", entityType: "expense", entityId: e?.id ?? null, details: { amount: v.amount } });
  });
  revalidatePath("/dashboard/expenses");
  return { message: `Expense of ${peso(v.amount)} added.` };
});

export const deleteExpenseAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  const id = uuid.parse(fd.get("id"));
  await tenantTx(ctx.businessId, async (d) => {
    const e = await d.one(`delete from expenses where id = $1 and business_id = $2 returning amount`, [id, ctx.businessId]);
    if (!e) throw new AppError("Expense not found.");
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "expense.deleted", entityType: "expense", entityId: id, details: e });
  });
  revalidatePath("/dashboard/expenses");
  return { message: "Expense deleted." };
});
