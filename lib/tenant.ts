import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { AppError } from "@/lib/action";
import { getCurrentUser, type SessionUser } from "@/lib/auth";
import type { Role } from "@/lib/constants";
import { db, tenantTx } from "@/lib/db";
import { emailEnabled } from "@/lib/email";
import { getEntitlements, type Entitlements } from "@/lib/entitlements";

export type BusinessSummary = {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  is_demo: boolean;
  logo_data: string | null;
  brand_color: string | null;
};

export type TenantCtx = {
  user: SessionUser;
  role: Role;
  businessId: string;
  business: BusinessSummary;
  ent: Entitlements;
};

const getMembership = cache(async (userId: string) => {
  return db.one<{ role: Role } & BusinessSummary>(
    `select m.role, b.id, b.name, b.slug, b.status, b.is_demo, b.logo_data, b.brand_color
       from business_members m join businesses b on b.id = m.business_id
      where m.user_id = $1 and m.is_active`,
    [userId],
  );
});

/** Page guard: signed-in, verified user (redirects otherwise). */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (emailEnabled() && !user.email_verified_at) redirect("/verify-email");
  return user;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.platform_role !== "super_admin") notFound();
  return user;
}

export async function getOptionalTenant(): Promise<TenantCtx | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const m = await getMembership(user.id);
  if (!m) return null;
  const { role, ...business } = m;
  const ent = await tenantTx(business.id, (d) => getEntitlements(d, business.id));
  return { user, role, businessId: business.id, business, ent };
}

const loadTenant = cache(async (): Promise<TenantCtx> => {
  const user = await requireUser();
  const m = await getMembership(user.id);
  if (!m) redirect(user.platform_role === "super_admin" ? "/admin" : "/onboarding");
  const { role, ...business } = m;
  if (business.status === "suspended") redirect("/suspended");
  const ent = await tenantTx(business.id, (d) => getEntitlements(d, business.id));
  return { user, role, businessId: business.id, business, ent };
});

/** Page guard for the shop workspace. Optionally restrict to roles. */
export async function requireTenant(roles?: Role[]): Promise<TenantCtx> {
  const ctx = await loadTenant();
  if (roles && !roles.includes(ctx.role)) redirect("/dashboard?denied=1");
  return ctx;
}

/** Action guard: same checks, but throws a user-facing error instead of redirecting on role mismatch. */
export async function tenantAction(roles?: Role[]): Promise<TenantCtx> {
  const ctx = await loadTenant();
  if (roles && !roles.includes(ctx.role)) throw new AppError("You don't have permission to do that.");
  return ctx;
}

export const can = {
  manageTeam: (r: Role) => r === "owner",
  manageSettings: (r: Role) => r === "owner",
  manageBilling: (r: Role) => r === "owner",
  viewFinance: (r: Role) => r === "owner",
  recordPayments: (r: Role) => r === "owner" || r === "staff",
  manageCustomers: (r: Role) => r === "owner" || r === "staff",
  createRepairs: (r: Role) => r === "owner" || r === "staff",
  editRepairDetails: (r: Role) => r === "owner" || r === "staff",
  archiveRepairs: (r: Role) => r === "owner",
};
