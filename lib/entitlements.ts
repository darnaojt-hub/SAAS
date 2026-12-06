import { AppError } from "@/lib/action";
import type { Db } from "@/lib/db";

export type Feature =
  | "tracking_portal"
  | "qr_tickets"
  | "basic_dashboard"
  | "inventory"
  | "finance"
  | "warranty"
  | "branding"
  | "advanced_reports"
  | "branches"
  | "custom_templates"
  | "advanced_analytics"
  | "priority_support";

export type Entitlements = {
  planCode: string;
  planName: string;
  status: "trialing" | "active" | "expired" | "cancelled" | "none";
  billingCycle: "monthly" | "annual";
  trialEndsAt: Date | null;
  periodEnd: Date | null;
  daysLeft: number | null;
  maxUsers: number;
  maxOrdersPerMonth: number | null;
  features: string[];
  readOnly: boolean;
};

type SubRow = {
  code: string;
  name: string;
  status: string;
  billing_cycle: "monthly" | "annual";
  trial_ends_at: Date | null;
  current_period_end: Date | null;
  max_users: number;
  max_orders_per_month: number | null;
  features: string[];
};

/** Resolves the effective plan and status. Expiry is computed from dates, so no cron job is needed. */
export async function getEntitlements(d: Db, businessId: string): Promise<Entitlements> {
  const s = await d.one<SubRow>(
    `select p.code, p.name, s.status, s.billing_cycle, s.trial_ends_at, s.current_period_end,
            p.max_users, p.max_orders_per_month, p.features
       from subscriptions s join subscription_plans p on p.id = s.plan_id
      where s.business_id = $1`,
    [businessId],
  );
  if (!s) {
    return {
      planCode: "none", planName: "No plan", status: "none", billingCycle: "monthly", trialEndsAt: null, periodEnd: null,
      daysLeft: null, maxUsers: 1, maxOrdersPerMonth: 0, features: [], readOnly: true,
    };
  }
  const now = Date.now();
  let status: Entitlements["status"] = "expired";
  let end: Date | null = null;
  if (s.status === "trialing" && s.trial_ends_at) {
    end = s.trial_ends_at;
    status = s.trial_ends_at.getTime() > now ? "trialing" : "expired";
  } else if (s.status === "active" && s.current_period_end) {
    end = s.current_period_end;
    status = s.current_period_end.getTime() > now ? "active" : "expired";
  } else if (s.status === "cancelled") {
    status = "cancelled";
  }
  const daysLeft = end ? Math.max(0, Math.ceil((end.getTime() - now) / 86_400_000)) : null;
  return {
    planCode: s.code,
    planName: s.name,
    status,
    billingCycle: s.billing_cycle,
    trialEndsAt: s.trial_ends_at,
    periodEnd: s.current_period_end,
    daysLeft,
    maxUsers: s.max_users,
    maxOrdersPerMonth: s.max_orders_per_month,
    features: s.features,
    readOnly: status === "expired" || status === "cancelled",
  };
}

export function hasFeature(ent: Entitlements, f: Feature): boolean {
  return !ent.readOnly && ent.features.includes(f);
}

export function assertWritable(ent: Entitlements) {
  if (ent.readOnly) {
    throw new AppError("Your subscription has expired. Your records are safe — renew to create new records.");
  }
}

export function assertFeature(ent: Entitlements, f: Feature, label: string) {
  assertWritable(ent);
  if (!ent.features.includes(f)) throw new AppError(`${label} is available on the Professional plan and up.`);
}

export async function ordersThisMonth(d: Db, businessId: string): Promise<number> {
  const r = await d.one<{ n: number }>(
    `select count(*)::int as n from repair_orders
      where business_id = $1
        and created_at >= (date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila')`,
    [businessId],
  );
  return r?.n ?? 0;
}

export async function assertCanCreateOrder(d: Db, ent: Entitlements, businessId: string) {
  assertWritable(ent);
  if (ent.maxOrdersPerMonth !== null) {
    const n = await ordersThisMonth(d, businessId);
    if (n >= ent.maxOrdersPerMonth) {
      throw new AppError(`You've reached ${ent.maxOrdersPerMonth} repair orders this month on the ${ent.planName} plan. Upgrade for unlimited orders.`);
    }
  }
}

export async function assertCanAddMember(d: Db, ent: Entitlements, businessId: string) {
  assertWritable(ent);
  const r = await d.one<{ n: number }>(
    `select count(*)::int as n from business_members where business_id = $1 and is_active`,
    [businessId],
  );
  if ((r?.n ?? 0) >= ent.maxUsers) {
    throw new AppError(`The ${ent.planName} plan allows ${ent.maxUsers} user account${ent.maxUsers === 1 ? "" : "s"}. Upgrade to add more.`);
  }
}
