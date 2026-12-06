"use server";

import { redirect } from "next/navigation";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { TRIAL_DAYS, TRIAL_PLAN_CODE } from "@/lib/constants";
import { db, tx } from "@/lib/db";
import { emailEnabled } from "@/lib/email";
import { validLogo } from "@/lib/logo";
import { businessSchema, formObject } from "@/lib/validation";

function prefixFrom(name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  const p = letters.length > 1 ? letters.map((w) => w[0]).join("") : (letters[0] ?? "FT");
  return (p.slice(0, 4) || "FT").replace(/[^A-Z0-9]/g, "") || "FT";
}

export const createBusinessAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (emailEnabled() && !user.email_verified_at) redirect("/verify-email");
  const already = await db.one(`select 1 from business_members where user_id = $1`, [user.id]);
  if (already) redirect("/dashboard");

  const o = formObject(fd);
  const v = businessSchema.parse(o);
  const logo = validLogo(o.logo_data);
  const taken = await db.one(`select 1 from businesses where slug = $1`, [v.slug]);
  if (taken) throw new AppError("That workspace address is taken. Try another.", "slug");

  await tx(async (d) => {
    const b = await d.one<{ id: string }>(
      `insert into businesses (name, slug, owner_id, owner_name, address, contact_number, email, category, operating_hours, logo_data)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [v.name, v.slug, user.id, v.owner_name, v.address, v.contact_number, v.email, v.category, v.operating_hours, logo],
    );
    if (!b) throw new Error("business insert failed");
    await d.q(`insert into business_settings (business_id, ticket_prefix) values ($1, $2)`, [b.id, prefixFrom(v.name)]);
    await d.q(`insert into business_members (business_id, user_id, role) values ($1, $2, 'owner')`, [b.id, user.id]);
    await d.q(
      `insert into subscriptions (business_id, plan_id, status, trial_ends_at)
       select $1, id, 'trialing', now() + make_interval(days => $2) from subscription_plans where code = $3`,
      [b.id, TRIAL_DAYS, TRIAL_PLAN_CODE],
    );
    await d.q(
      `insert into notifications (business_id, type, title, body, link)
       values ($1, 'welcome', 'Welcome to FixTrack', 'Create your first repair order to see the tracking page in action.', '/dashboard/repairs/new')`,
      [b.id],
    );
    await audit(d, { businessId: b.id, actorId: user.id, action: "business.created", entityType: "business", entityId: b.id, details: { slug: v.slug } });
  });

  return { redirect: "/dashboard?toast=welcome" };
});
