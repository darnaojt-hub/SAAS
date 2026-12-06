"use server";

import { revalidatePath } from "next/cache";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth";
import { db, tenantTx, tx } from "@/lib/db";
import { assertCanAddMember } from "@/lib/entitlements";
import { peso } from "@/lib/format";
import { validLogo } from "@/lib/logo";
import { tenantAction, type TenantCtx } from "@/lib/tenant";
import {
  businessSchema,
  formObject,
  memberSchema,
  password as passwordSchema,
  settingsSchema,
  subscriptionPaymentSchema,
  supportSchema,
  uuid,
} from "@/lib/validation";

function assertNotDemo(ctx: TenantCtx) {
  if (ctx.business.is_demo) throw new AppError("This action is disabled in the demo workspace.");
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export const markAllReadAction = safeAction(async () => {
  const ctx = await tenantAction();
  await tenantTx(ctx.businessId, (d) =>
    d.q(`update notifications set read_at = now() where business_id = $1 and read_at is null and (user_id is null or user_id = $2)`, [
      ctx.businessId,
      ctx.user.id,
    ]),
  );
  revalidatePath("/dashboard", "layout");
  return { message: "All caught up." };
});

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------
export const addMemberAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  assertNotDemo(ctx);
  const v = memberSchema.parse(formObject(fd));
  const existing = await db.one<{ id: string }>(`select id from users where lower(email) = $1`, [v.email]);
  if (existing) {
    const member = await db.one(`select 1 from business_members where user_id = $1`, [existing.id]);
    if (member) throw new AppError("That email already belongs to a FixTrack workspace.", "email");
    throw new AppError("That email already has a FixTrack account. Use a different email for this staff account.", "email");
  }
  await tenantTx(ctx.businessId, (d) => assertCanAddMember(d, ctx.ent, ctx.businessId));
  const hash = await hashPassword(v.password);
  await tx(async (d) => {
    const u = await d.one<{ id: string }>(
      `insert into users (email, password_hash, full_name, email_verified_at) values ($1, $2, $3, now()) returning id`,
      [v.email, hash, v.full_name],
    );
    await d.q(`insert into business_members (business_id, user_id, role) values ($1, $2, $3)`, [ctx.businessId, u!.id, v.role]);
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "team.member_added", entityType: "user", entityId: u!.id, details: { role: v.role } });
  });
  revalidatePath("/dashboard/team");
  return { message: `${v.full_name} can now log in with ${v.email} and the temporary password you set.` };
});

async function loadMember(ctx: TenantCtx, userId: string) {
  const m = await db.one<{ role: string; is_active: boolean; full_name: string }>(
    `select m.role, m.is_active, u.full_name from business_members m join users u on u.id = m.user_id where m.business_id = $1 and m.user_id = $2`,
    [ctx.businessId, userId],
  );
  if (!m) throw new AppError("Team member not found.");
  if (m.role === "owner") throw new AppError("The owner account can't be changed here.");
  return m;
}

export const updateMemberAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  assertNotDemo(ctx);
  const userId = uuid.parse(fd.get("user_id"));
  const op = String(fd.get("op") ?? "");
  const m = await loadMember(ctx, userId);

  if (op === "toggle") {
    if (!m.is_active) await tenantTx(ctx.businessId, (d) => assertCanAddMember(d, ctx.ent, ctx.businessId));
    await tx(async (d) => {
      await d.q(`update business_members set is_active = not is_active where business_id = $1 and user_id = $2`, [ctx.businessId, userId]);
      await d.q(`update users set is_active = $2 where id = $1`, [userId, !m.is_active]);
      if (m.is_active) await d.q(`delete from sessions where user_id = $1`, [userId]);
      await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: m.is_active ? "team.member_deactivated" : "team.member_reactivated", entityType: "user", entityId: userId });
    });
    revalidatePath("/dashboard/team");
    return { message: m.is_active ? `${m.full_name} was deactivated and signed out.` : `${m.full_name} was reactivated.` };
  }

  if (op === "role") {
    const role = String(fd.get("role") ?? "");
    if (role !== "staff" && role !== "technician") throw new AppError("Choose staff or technician.");
    await tx(async (d) => {
      await d.q(`update business_members set role = $3 where business_id = $1 and user_id = $2`, [ctx.businessId, userId, role]);
      await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "team.role_changed", entityType: "user", entityId: userId, details: { role } });
    });
    revalidatePath("/dashboard/team");
    return { message: `${m.full_name}'s role was updated.` };
  }

  if (op === "password") {
    const pw = passwordSchema.safeParse(String(fd.get("password") ?? ""));
    if (!pw.success) throw new AppError(pw.error.issues[0]?.message ?? "Invalid password", "password");
    await tx(async (d) => {
      await d.q(`update users set password_hash = $2 where id = $1`, [userId, await hashPassword(pw.data)]);
      await d.q(`delete from sessions where user_id = $1`, [userId]);
      await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "team.password_reset", entityType: "user", entityId: userId });
    });
    return { message: `Password reset for ${m.full_name}. Share the new temporary password with them.` };
  }

  throw new AppError("Unknown action.");
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export const updateBusinessAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  const o = formObject(fd);
  const v = businessSchema.omit({ slug: true }).parse(o);
  const logo = validLogo(o.logo_data);
  await tenantTx(ctx.businessId, async (d) => {
    await d.q(
      `update businesses set name = $2, owner_name = $3, address = $4, contact_number = $5, email = $6, category = $7,
              operating_hours = $8, logo_data = $9 where id = $1`,
      [ctx.businessId, v.name, v.owner_name, v.address, v.contact_number, v.email, v.category, v.operating_hours, logo],
    );
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "settings.business_updated", entityType: "business", entityId: ctx.businessId });
  });
  revalidatePath("/dashboard", "layout");
  return { message: "Business profile saved." };
});

export const updateSettingsAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  const v = settingsSchema.parse(formObject(fd));
  const branding = ctx.ent.features.includes("branding") && !ctx.ent.readOnly;
  await tenantTx(ctx.businessId, async (d) => {
    await d.q(
      `update business_settings set ticket_prefix = $2, receipt_footer = $3, repair_terms = $4, warranty_policy = $5,
              default_warranty_days = $6, notify_email_on_status = $7 where business_id = $1`,
      [
        ctx.businessId, v.ticket_prefix,
        branding ? (v.receipt_footer ?? null) : null,
        v.repair_terms ?? null, v.warranty_policy ?? null, v.default_warranty_days, v.notify_email_on_status,
      ],
    );
    if (branding) await d.q(`update businesses set brand_color = $2 where id = $1`, [ctx.businessId, v.brand_color ?? null]);
    await audit(d, { businessId: ctx.businessId, actorId: ctx.user.id, action: "settings.updated", entityType: "business", entityId: ctx.businessId });
  });
  revalidatePath("/dashboard", "layout");
  return { message: "Settings saved." };
});

// ---------------------------------------------------------------------------
// Subscription (manual GCash verification)
// ---------------------------------------------------------------------------
export const submitSubscriptionPaymentAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction(["owner"]);
  assertNotDemo(ctx);
  const v = subscriptionPaymentSchema.parse(formObject(fd));
  const plan = await db.one<{ id: string; name: string; price_monthly: number; price_annual: number; max_users: number }>(
    `select id, name, price_monthly::float8 as price_monthly, price_annual::float8 as price_annual, max_users from subscription_plans where code = $1 and is_active`,
    [v.plan_code],
  );
  if (!plan) throw new AppError("That plan isn't available.");
  const pending = await db.one(`select 1 from subscription_payments where business_id = $1 and status = 'pending'`, [ctx.businessId]);
  if (pending) throw new AppError("You already have a payment waiting for verification. We'll review it shortly.");
  const amount = v.billing_cycle === "annual" ? plan.price_annual : plan.price_monthly;
  await tenantTx(ctx.businessId, async (d) => {
    const members = await d.one<{ n: number }>(`select count(*)::int as n from business_members where business_id = $1 and is_active`, [ctx.businessId]);
    if ((members?.n ?? 0) > plan.max_users) {
      throw new AppError(`The ${plan.name} plan allows ${plan.max_users} user account${plan.max_users === 1 ? "" : "s"}. Deactivate team members first.`);
    }
    await d.q(
      `insert into subscription_payments (business_id, plan_id, billing_cycle, amount, method, reference_number, payer_name, payer_number, submitted_by)
       values ($1, $2, $3, $4, 'gcash', $5, $6, $7, $8)`,
      [ctx.businessId, plan.id, v.billing_cycle, amount, v.reference_number.replace(/\s+/g, ""), v.payer_name, v.payer_number, ctx.user.id],
    );
    await audit(d, {
      businessId: ctx.businessId,
      actorId: ctx.user.id,
      action: "subscription.payment_submitted",
      details: { plan: v.plan_code, cycle: v.billing_cycle, amount },
    });
  });
  revalidatePath("/dashboard/subscription");
  return { message: `Payment of ${peso(amount)} submitted. Your plan activates once we verify the reference number.` };
});

// ---------------------------------------------------------------------------
// Support
// ---------------------------------------------------------------------------
export const createTicketAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const ctx = await tenantAction();
  assertNotDemo(ctx);
  const v = supportSchema.parse(formObject(fd));
  await tenantTx(ctx.businessId, async (d) => {
    await d.q(`insert into support_tickets (business_id, created_by, subject, body) values ($1, $2, $3, $4)`, [
      ctx.businessId,
      ctx.user.id,
      v.subject,
      v.body,
    ]);
  });
  revalidatePath("/dashboard/support");
  return { message: "Thanks — our team will reply here soon." };
});
