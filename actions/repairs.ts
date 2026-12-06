"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { trackingToken } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { REPAIR_STATUSES, STATUS_LABEL, type RepairStatus } from "@/lib/constants";
import type { Db } from "@/lib/db";
import { tenantTx } from "@/lib/db";
import { assertCanCreateOrder, assertWritable } from "@/lib/entitlements";
import { peso } from "@/lib/format";
import { emailCustomer, notifyShop } from "@/lib/notify";
import { tenantAction, type TenantCtx } from "@/lib/tenant";
import { trackingUrl } from "@/lib/url";
import { approvalSchema, formObject, noteSchema, repairSchema, statusUpdateSchema, uuid } from "@/lib/validation";

const digits = (s: string) => s.replace(/\D/g, "");

type OrderLock = {
  id: string;
  status: RepairStatus;
  technician_id: string | null;
  ticket_number: string;
  tracking_token: string;
  device_brand: string;
  device_model: string;
  customer_email: string | null;
  customer_name: string;
  notify_email: boolean;
};

async function lockOrder(d: Db, businessId: string, id: string): Promise<OrderLock> {
  const o = await d.one<OrderLock>(
    `select r.id, r.status, r.technician_id, r.ticket_number, r.tracking_token, r.device_brand, r.device_model,
            c.email as customer_email, c.full_name as customer_name, s.notify_email_on_status as notify_email
       from repair_orders r
       join customers c on c.id = r.customer_id
       join business_settings s on s.business_id = r.business_id
      where r.id = $1 and r.business_id = $2
      for update of r`,
    [id, businessId],
  );
  if (!o) throw new AppError("Repair order not found.");
  return o;
}

function assertCanWork(ctx: TenantCtx, o: OrderLock) {
  if (ctx.role === "technician" && o.technician_id !== ctx.user.id) {
    throw new AppError("This repair isn't assigned to you.");
  }
}

async function assertMember(d: Db, businessId: string, userId: string | undefined) {
  if (!userId) return;
  const m = await d.one(`select 1 from business_members where business_id = $1 and user_id = $2 and is_active`, [businessId, userId]);
  if (!m) throw new AppError("Choose a technician from your team.", "technician_id");
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------
export const createRepairAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner", "staff"]);
  const v = repairSchema.parse(formObject(fd));
  const B = ctx.businessId;

  const created = await tenantTx(B, async (d) => {
    await assertCanCreateOrder(d, ctx.ent, B);

    let customerId = v.customer_id ?? null;
    let linkedExisting = false;
    if (customerId) {
      const c = await d.one(`select 1 from customers where id = $1 and business_id = $2`, [customerId, B]);
      if (!c) throw new AppError("Customer not found.", "customer_name");
    } else {
      if (!v.customer_name) throw new AppError("Enter the customer's name.", "customer_name");
      if (!v.customer_phone && !v.customer_email) throw new AppError("Enter a contact number or email.", "customer_phone");
      const existing = v.customer_phone
        ? await d.one<{ id: string; email: string | null }>(
            `select id, email from customers
              where business_id = $1 and archived_at is null and regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = $2
              order by created_at limit 1`,
            [B, digits(v.customer_phone)],
          )
        : await d.one<{ id: string; email: string | null }>(
            `select id, email from customers where business_id = $1 and archived_at is null and lower(email) = $2 order by created_at limit 1`,
            [B, v.customer_email],
          );
      if (existing) {
        customerId = existing.id;
        linkedExisting = true;
        if (!existing.email && v.customer_email) {
          await d.q(`update customers set email = $2 where id = $1`, [existing.id, v.customer_email]);
        }
      } else {
        const c = await d.one<{ id: string }>(
          `insert into customers (business_id, full_name, phone, email) values ($1, $2, $3, $4) returning id`,
          [B, v.customer_name, v.customer_phone ?? null, v.customer_email ?? null],
        );
        customerId = c!.id;
      }
    }

    await assertMember(d, B, v.technician_id);

    const seq = await d.one<{ ticket_prefix: string; ticket_seq: number; default_warranty_days: number }>(
      `update business_settings set ticket_seq = ticket_seq + 1 where business_id = $1
       returning ticket_prefix, ticket_seq, default_warranty_days`,
      [B],
    );
    if (!seq) throw new Error("business settings missing");
    const ticket = `${seq.ticket_prefix}-${String(seq.ticket_seq).padStart(6, "0")}`;

    const order = await d.one<{ id: string; tracking_token: string }>(
      `insert into repair_orders (business_id, customer_id, ticket_number, tracking_token, device_category, device_brand, device_model,
         serial_imei, reported_issue, physical_condition, accessories, initial_diagnosis, technician_id, priority,
         estimated_cost, final_cost, estimated_completion, warranty_days, internal_notes, customer_notes, created_by, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
               case when $12::text is not null then 'under_diagnosis' else 'received' end)
       returning id, tracking_token`,
      [
        B, customerId, ticket, trackingToken(), v.device_category, v.device_brand, v.device_model,
        v.serial_imei ?? null, v.reported_issue, v.physical_condition ?? null, v.accessories ?? null, v.initial_diagnosis ?? null,
        v.technician_id ?? null, v.priority, v.estimated_cost ?? null, v.final_cost ?? null, v.estimated_completion ?? null,
        v.warranty_days ?? seq.default_warranty_days, v.internal_notes ?? null, v.customer_notes ?? null, ctx.user.id,
      ],
    );
    if (!order) throw new Error("repair insert failed");

    await d.q(
      `insert into repair_status_history (business_id, repair_order_id, from_status, to_status, note, changed_by)
       values ($1, $2, null, 'received', 'Device received at the counter', $3)`,
      [B, order.id, ctx.user.id],
    );
    if (v.initial_diagnosis) {
      await d.q(
        `insert into repair_status_history (business_id, repair_order_id, from_status, to_status, note, changed_by)
         values ($1, $2, 'received', 'under_diagnosis', null, $3)`,
        [B, order.id, ctx.user.id],
      );
    }

    if (v.deposit && v.deposit > 0) {
      await d.q(
        `insert into payments (business_id, repair_order_id, customer_id, kind, method, amount, received_by)
         values ($1, $2, $3, 'deposit', $4, $5, $6)`,
        [B, order.id, customerId, v.deposit_method ?? "cash", v.deposit, ctx.user.id],
      );
    }

    await notifyShop(d, B, {
      type: "repair.created",
      title: `New repair ${ticket}`,
      body: `${v.device_brand} ${v.device_model} — ${v.reported_issue.slice(0, 80)}`,
      link: `/dashboard/repairs/${order.id}`,
    });
    if (v.technician_id && v.technician_id !== ctx.user.id) {
      await notifyShop(d, B, {
        type: "repair.assigned",
        title: `${ticket} was assigned to you`,
        body: `${v.device_brand} ${v.device_model}`,
        link: `/dashboard/repairs/${order.id}`,
        userId: v.technician_id,
      });
    }
    await audit(d, { businessId: B, actorId: ctx.user.id, action: "repair.created", entityType: "repair_order", entityId: order.id, details: { ticket, linkedExisting } });
    const email = v.customer_email ?? (await d.one<{ email: string | null }>(`select email from customers where id = $1`, [customerId]))?.email ?? null;
    return { ...order, ticket, email };
  });

  await emailCustomer({
    to: created.email,
    shopName: ctx.business.name,
    subject: `Repair ${created.ticket} received`,
    text: `We've received your ${v.device_brand} ${v.device_model} for repair (ticket ${created.ticket}).\n\nYou can follow its progress anytime using the link below.`,
    trackingUrl: await trackingUrl(created.tracking_token),
  });

  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/repairs/${created.id}?toast=created`);
});

export const updateRepairAction = safeAction(async (id: string, _prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner", "staff"]);
  uuid.parse(id);
  const v = repairSchema.parse(formObject(fd));
  await tenantTx(ctx.businessId, async (d) => {
    assertWritable(ctx.ent);
    const before = await lockOrder(d, ctx.businessId, id);
    await assertMember(d, ctx.businessId, v.technician_id);
    await d.q(
      `update repair_orders set device_category = $3, device_brand = $4, device_model = $5, serial_imei = $6, reported_issue = $7,
         physical_condition = $8, accessories = $9, initial_diagnosis = $10, technician_id = $11, priority = $12,
         estimated_cost = $13, final_cost = $14, estimated_completion = $15, warranty_days = coalesce($16, warranty_days),
         internal_notes = $17, customer_notes = $18
       where id = $1 and business_id = $2`,
      [
        id, ctx.businessId, v.device_category, v.device_brand, v.device_model, v.serial_imei ?? null, v.reported_issue,
        v.physical_condition ?? null, v.accessories ?? null, v.initial_diagnosis ?? null, v.technician_id ?? null, v.priority,
        v.estimated_cost ?? null, v.final_cost ?? null, v.estimated_completion ?? null, v.warranty_days ?? null,
        v.internal_notes ?? null, v.customer_notes ?? null,
      ],
    );
    if (v.technician_id && v.technician_id !== before.technician_id && v.technician_id !== ctx.user.id) {
      await notifyShop(d, ctx.businessId, {
        type: "repair.assigned",
        title: `${before.ticket_number} was assigned to you`,
        link: `/dashboard/repairs/${id}`,
        userId: v.technician_id,
      });
    }
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "repair.updated", entityType: "repair_order", entityId: id });
  });
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/repairs/${id}?toast=saved`);
});

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------
const TECH_ALLOWED: RepairStatus[] = ["under_diagnosis", "awaiting_parts", "in_progress", "quality_testing", "ready_for_pickup", "unrepairable"];

async function applyStatus(ctx: TenantCtx, id: string, status: RepairStatus, note: string | null, visible: boolean) {
  const result = await tenantTx(ctx.businessId, async (d) => {
    const o = await lockOrder(d, ctx.businessId, id);
    assertCanWork(ctx, o);
    if (ctx.role === "technician" && !TECH_ALLOWED.includes(status)) {
      throw new AppError("Only the front desk or owner can release or cancel a repair.");
    }
    if (status === "awaiting_approval") {
      throw new AppError("Use “Request approval” to send the estimate to the customer.");
    }
    if (o.status === status && !note) throw new AppError(`Already ${STATUS_LABEL[status]}.`);
    await d.q(
      `update repair_orders
          set status = $3,
              completed_at = case when $3 in ('ready_for_pickup', 'released') then coalesce(completed_at, now())
                                  when $3 in ('received','under_diagnosis','awaiting_parts','in_progress','quality_testing') then null
                                  else completed_at end,
              released_at = case when $3 = 'released' then coalesce(released_at, now()) else null end,
              approval_status = case when approval_status = 'pending' and $3 not in ('awaiting_approval') then 'not_required' else approval_status end
        where id = $1 and business_id = $2`,
      [id, ctx.businessId, status],
    );
    if (o.status !== status) {
      await d.q(`update repair_approvals set status = 'withdrawn' where repair_order_id = $1 and status = 'pending'`, [id]);
    }
    await d.q(
      `insert into repair_status_history (business_id, repair_order_id, from_status, to_status, note, is_customer_visible, changed_by)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [ctx.businessId, id, o.status, status, note, visible, ctx.user.id],
    );
    if (status === "ready_for_pickup" && o.status !== status) {
      await notifyShop(d, ctx.businessId, {
        type: "repair.ready",
        title: `${o.ticket_number} is ready for pickup`,
        body: `${o.device_brand} ${o.device_model} · ${o.customer_name}`,
        link: `/dashboard/repairs/${id}`,
      });
    }
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "repair.status", entityType: "repair_order", entityId: id, details: { from: o.status, to: status } });
    return o;
  });

  if (result.notify_email && result.status !== status && visible) {
    const label = STATUS_LABEL[status];
    await emailCustomer({
      to: result.customer_email,
      shopName: ctx.business.name,
      subject: status === "ready_for_pickup" ? `Your ${result.device_model} is ready for pickup` : `Repair ${result.ticket_number}: ${label}`,
      text:
        status === "ready_for_pickup"
          ? `Good news, ${result.customer_name}! Your ${result.device_brand} ${result.device_model} (ticket ${result.ticket_number}) is ready for pickup.${note ? `\n\n${note}` : ""}`
          : `Your ${result.device_brand} ${result.device_model} (ticket ${result.ticket_number}) is now: ${label}.${note ? `\n\n${note}` : ""}`,
      trackingUrl: await trackingUrl(result.tracking_token),
    });
  }
  revalidatePath("/dashboard", "layout");
}

export const updateStatusAction = safeAction(async (id: string, _prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction();
  uuid.parse(id);
  const v = statusUpdateSchema.parse(formObject(fd));
  await applyStatus(ctx, id, v.status, v.note ?? null, v.customer_visible);
  return { message: `Status updated to ${STATUS_LABEL[v.status]}.` };
});

/** Used by the Kanban board (drag & drop). */
export const moveRepairAction = safeAction(async (id: string, status: string) => {
  const ctx = await tenantAction();
  uuid.parse(id);
  if (!REPAIR_STATUSES.includes(status as RepairStatus)) throw new AppError("Unknown status.");
  await applyStatus(ctx, id, status as RepairStatus, null, true);
  return { message: `Moved to ${STATUS_LABEL[status as RepairStatus]}.` };
});

// ---------------------------------------------------------------------------
// Notes, approvals, archive
// ---------------------------------------------------------------------------
export const addNoteAction = safeAction(async (id: string, _prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction();
  uuid.parse(id);
  const v = noteSchema.parse(formObject(fd));
  await tenantTx(ctx.businessId, async (d) => {
    const o = await lockOrder(d, ctx.businessId, id);
    assertCanWork(ctx, o);
    await d.q(
      `insert into repair_notes (business_id, repair_order_id, author_id, body, is_customer_visible) values ($1, $2, $3, $4, $5)`,
      [ctx.businessId, id, ctx.user.id, v.body, v.customer_visible],
    );
  });
  revalidatePath(`/dashboard/repairs/${id}`);
  return { message: v.customer_visible ? "Update posted to the tracking page." : "Internal note added." };
});

export const requestApprovalAction = safeAction(async (id: string, _prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction();
  uuid.parse(id);
  const v = approvalSchema.parse(formObject(fd));
  const o = await tenantTx(ctx.businessId, async (d) => {
    assertWritable(ctx.ent);
    const o = await lockOrder(d, ctx.businessId, id);
    assertCanWork(ctx, o);
    if (["released", "cancelled"].includes(o.status)) throw new AppError("This repair is already closed.");
    await d.q(`update repair_approvals set status = 'withdrawn' where repair_order_id = $1 and status = 'pending'`, [id]);
    await d.q(
      `insert into repair_approvals (business_id, repair_order_id, amount, description, requested_by) values ($1, $2, $3, $4, $5)`,
      [ctx.businessId, id, v.amount, v.description, ctx.user.id],
    );
    await d.q(
      `update repair_orders set status = 'awaiting_approval', approval_status = 'pending', estimated_cost = $3 where id = $1 and business_id = $2`,
      [id, ctx.businessId, v.amount],
    );
    await d.q(
      `insert into repair_status_history (business_id, repair_order_id, from_status, to_status, note, changed_by)
       values ($1, $2, $3, 'awaiting_approval', $4, $5)`,
      [ctx.businessId, id, o.status, `Estimate of ${peso(v.amount)} sent for approval: ${v.description}`, ctx.user.id],
    );
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "repair.approval_requested", entityType: "repair_order", entityId: id, details: { amount: v.amount } });
    return o;
  });
  const url = await trackingUrl(o.tracking_token);
  const sent = await emailCustomer({
    to: o.customer_email,
    shopName: ctx.business.name,
    subject: `Approval needed for repair ${o.ticket_number}`,
    text: `Hi ${o.customer_name},\n\nWe've diagnosed your ${o.device_brand} ${o.device_model}. The estimated repair cost is ${peso(v.amount)}.\n\n${v.description}\n\nPlease approve or decline the estimate on your tracking page.`,
    trackingUrl: url,
  });
  revalidatePath("/dashboard", "layout");
  return {
    message: sent ? "Estimate sent. The customer was emailed." : "Estimate posted. Share the tracking link so the customer can approve it.",
  };
});

export const archiveRepairAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  const id = uuid.parse(fd.get("id"));
  const archive = fd.get("archive") === "1";
  await tenantTx(ctx.businessId, async (d) => {
    await d.q(`update repair_orders set archived_at = case when $3::boolean then now() else null end where id = $1 and business_id = $2`, [
      id,
      ctx.businessId,
      archive,
    ]);
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: archive ? "repair.archived" : "repair.unarchived", entityType: "repair_order", entityId: id });
  });
  revalidatePath("/dashboard", "layout");
  return { message: archive ? "Repair order archived." : "Repair order restored." };
});
