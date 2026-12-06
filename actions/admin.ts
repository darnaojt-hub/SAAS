"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { tx } from "@/lib/db";
import { peso } from "@/lib/format";
import { requireSuperAdmin } from "@/lib/tenant";
import { formObject, optText, text, uuid } from "@/lib/validation";

const done = (path: string, message: string): ActionState => {
  revalidatePath(path, "layout");
  return { ok: true, message };
};

export const setBusinessStatusAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const id = uuid.parse(fd.get("id"));
  const status = fd.get("status") === "suspended" ? "suspended" : "active";
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 500) || null;
  await tx(async (d) => {
    const b = await d.one<{ is_demo: boolean }>(`select is_demo from businesses where id = $1`, [id]);
    if (!b) throw new AppError("Business not found.");
    await d.q(`update businesses set status = $2, suspended_reason = $3 where id = $1`, [id, status, status === "suspended" ? reason : null]);
    await audit(d, { businessId: id, actorId: admin.id, action: `admin.business_${status}`, entityType: "business", entityId: id, details: { reason } });
  });
  return done("/admin", status === "suspended" ? "Business suspended." : "Business activated.");
});

function periodSql(cycle: string) {
  return cycle === "annual" ? "interval '1 year'" : "interval '1 month'";
}

export const reviewPaymentAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const id = uuid.parse(fd.get("id"));
  const decision = fd.get("decision") === "approve" ? "approved" : fd.get("decision") === "reject" ? "rejected" : null;
  if (!decision) throw new AppError("Choose approve or reject.");
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;

  const msg = await tx(async (d) => {
    const p = await d.one<{ business_id: string; plan_id: string; billing_cycle: string; amount: number; status: string; reference_number: string }>(
      `select business_id, plan_id, billing_cycle, amount::float8 as amount, status, reference_number from subscription_payments where id = $1 for update`,
      [id],
    );
    if (!p) throw new AppError("Payment not found.");
    if (p.status !== "pending") throw new AppError(`This payment was already ${p.status}.`);
    await d.q(`update subscription_payments set status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4 where id = $1`, [
      id,
      decision,
      admin.id,
      note,
    ]);
    if (decision === "approved") {
      const s = await d.one<{ plan_id: string; status: string; current_period_end: Date | null }>(
        `select plan_id, status, current_period_end from subscriptions where business_id = $1 for update`,
        [p.business_id],
      );
      const extend = s && s.status === "active" && s.plan_id === p.plan_id && s.current_period_end && s.current_period_end.getTime() > Date.now();
      const period = periodSql(p.billing_cycle);
      if (s) {
        await d.q(
          `update subscriptions
              set plan_id = $2, status = 'active', billing_cycle = $3, cancelled_at = null,
                  current_period_start = case when $4::boolean then current_period_start else now() end,
                  current_period_end = case when $4::boolean then current_period_end + ${period} else now() + ${period} end
            where business_id = $1`,
          [p.business_id, p.plan_id, p.billing_cycle, Boolean(extend)],
        );
      } else {
        await d.q(
          `insert into subscriptions (business_id, plan_id, status, billing_cycle, current_period_start, current_period_end)
           values ($1, $2, 'active', $3, now(), now() + ${period})`,
          [p.business_id, p.plan_id, p.billing_cycle],
        );
      }
      await d.q(
        `insert into notifications (business_id, type, title, body, link) values ($1, 'subscription.approved', 'Payment verified', $2, '/dashboard/subscription')`,
        [p.business_id, `Your ${peso(p.amount)} payment (ref ${p.reference_number}) was verified. Your plan is active.`],
      );
    } else {
      await d.q(
        `insert into notifications (business_id, type, title, body, link) values ($1, 'subscription.rejected', 'Payment could not be verified', $2, '/dashboard/subscription')`,
        [p.business_id, note ?? `We couldn't verify reference ${p.reference_number}. Please check the number and resubmit.`],
      );
    }
    await audit(d, { businessId: p.business_id, actorId: admin.id, action: `admin.payment_${decision}`, entityType: "subscription_payment", entityId: id, details: { amount: p.amount, note } });
    return decision === "approved" ? "Payment approved and plan activated." : "Payment rejected.";
  });
  return done("/admin", msg);
});

const adminSubSchema = z.object({
  business_id: uuid,
  plan_code: z.enum(["starter", "professional", "business"]),
  status: z.enum(["trialing", "active", "cancelled"]),
  days: z.coerce.number().int().min(0).max(3660),
});

export const adminSetSubscriptionAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const v = adminSubSchema.parse(formObject(fd));
  await tx(async (d) => {
    const plan = await d.one<{ id: string }>(`select id from subscription_plans where code = $1`, [v.plan_code]);
    if (!plan) throw new AppError("Plan not found.");
    await d.q(
      `insert into subscriptions (business_id, plan_id, status, trial_ends_at, current_period_start, current_period_end, cancelled_at)
       values ($1, $2, $3,
               case when $3 = 'trialing' then now() + make_interval(days => $4) end,
               case when $3 = 'active' then now() end,
               case when $3 = 'active' then now() + make_interval(days => $4) end,
               case when $3 = 'cancelled' then now() end)
       on conflict (business_id) do update set
         plan_id = excluded.plan_id, status = excluded.status,
         trial_ends_at = coalesce(excluded.trial_ends_at, subscriptions.trial_ends_at),
         current_period_start = coalesce(excluded.current_period_start, subscriptions.current_period_start),
         current_period_end = coalesce(excluded.current_period_end, subscriptions.current_period_end),
         cancelled_at = excluded.cancelled_at`,
      [v.business_id, plan.id, v.status, v.days],
    );
    await audit(d, { businessId: v.business_id, actorId: admin.id, action: "admin.subscription_set", entityType: "business", entityId: v.business_id, details: v });
  });
  return done("/admin", "Subscription updated.");
});

const planSchema = z.object({
  id: uuid,
  name: text(60, "Name"),
  description: optText(200),
  price_monthly: z.coerce.number().min(0).max(1_000_000),
  price_annual: z.coerce.number().min(0).max(10_000_000),
  max_users: z.coerce.number().int().min(1).max(1000),
  max_orders_per_month: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().int().min(1).max(1_000_000).nullable()),
  is_active: z.preprocess((v) => v === "on", z.boolean()),
});

export const updatePlanAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const v = planSchema.parse(formObject(fd));
  await tx(async (d) => {
    await d.q(
      `update subscription_plans set name = $2, description = $3, price_monthly = $4, price_annual = $5, max_users = $6,
              max_orders_per_month = $7, is_active = $8 where id = $1`,
      [v.id, v.name, v.description ?? null, v.price_monthly, v.price_annual, v.max_users, v.max_orders_per_month, v.is_active],
    );
    await audit(d, { businessId: null, actorId: admin.id, action: "admin.plan_updated", entityType: "subscription_plan", entityId: v.id, details: v });
  });
  return done("/admin/plans", `${v.name} plan saved.`);
});

export const createAnnouncementAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const v = z
    .object({ title: text(120, "Title"), body: text(500, "Message"), level: z.enum(["info", "warning"]) })
    .parse(formObject(fd));
  await tx(async (d) => {
    await d.q(`insert into announcements (title, body, level, created_by) values ($1, $2, $3, $4)`, [v.title, v.body, v.level, admin.id]);
    await audit(d, { businessId: null, actorId: admin.id, action: "admin.announcement_created", details: { title: v.title } });
  });
  return done("/admin/announcements", "Announcement published to all workspaces.");
});

export const toggleAnnouncementAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const id = uuid.parse(fd.get("id"));
  await tx(async (d) => {
    await d.q(`update announcements set is_active = not is_active where id = $1`, [id]);
    await audit(d, { businessId: null, actorId: admin.id, action: "admin.announcement_toggled", entityType: "announcement", entityId: id });
  });
  return done("/admin/announcements", "Announcement updated.");
});

export const replyTicketAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const v = z
    .object({ id: uuid, reply: optText(5000), status: z.enum(["open", "in_progress", "closed"]) })
    .parse(formObject(fd));
  await tx(async (d) => {
    const t = await d.one<{ business_id: string; subject: string }>(
      `update support_tickets set status = $2,
              admin_reply = coalesce($3, admin_reply),
              replied_at = case when $3::text is not null then now() else replied_at end
        where id = $1 returning business_id, subject`,
      [v.id, v.status, v.reply ?? null],
    );
    if (!t) throw new AppError("Ticket not found.");
    if (v.reply) {
      await d.q(
        `insert into notifications (business_id, type, title, body, link) values ($1, 'support.reply', 'Support replied', $2, '/dashboard/support')`,
        [t.business_id, t.subject],
      );
    }
    await audit(d, { businessId: t.business_id, actorId: admin.id, action: "admin.ticket_updated", entityType: "support_ticket", entityId: v.id, details: { status: v.status } });
  });
  return done("/admin/support", "Ticket updated.");
});

export const updateSystemSettingsAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const v = z
    .object({
      gcash_number: z.string().trim().max(30).regex(/^[0-9+\s-]*$/, "Digits only"),
      gcash_name: z.string().trim().max(120),
      support_email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
    })
    .parse(formObject(fd));
  await tx(async (d) => {
    for (const [key, value] of Object.entries(v)) {
      await d.q(
        `insert into system_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`,
        [key, value],
      );
    }
    await audit(d, { businessId: null, actorId: admin.id, action: "admin.settings_updated", details: v });
  });
  return done("/admin/settings", "System settings saved.");
});

export const toggleUserAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const admin = await requireSuperAdmin();
  const id = uuid.parse(fd.get("id"));
  if (id === admin.id) throw new AppError("You can't deactivate your own account.");
  await tx(async (d) => {
    const u = await d.one<{ is_active: boolean }>(`update users set is_active = not is_active where id = $1 returning is_active`, [id]);
    if (!u) throw new AppError("User not found.");
    if (!u.is_active) await d.q(`delete from sessions where user_id = $1`, [id]);
    await audit(d, { businessId: null, actorId: admin.id, action: u.is_active ? "admin.user_activated" : "admin.user_deactivated", entityType: "user", entityId: id });
  });
  return done("/admin/users", "User updated.");
});
