"use server";

import { redirect } from "next/navigation";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import {
  clientIp,
  createSession,
  destroySession,
  getCurrentUser,
  hashPassword,
  revokeOtherSessions,
  superAdminEmails,
  verifyPassword,
} from "@/lib/auth";
import { consumeAuthToken, sendResetEmail, sendVerificationEmail } from "@/lib/auth-tokens";
import { db } from "@/lib/db";
import { emailEnabled } from "@/lib/email";
import { DEMO_EMAIL_DOMAIN } from "@/lib/logo";
import { rateLimit } from "@/lib/rate-limit";
import { safeNext } from "@/lib/utils";
import { changePasswordSchema, email as emailSchema, formObject, loginSchema, registerSchema, resetSchema } from "@/lib/validation";

async function limit(key: string, max: number, windowMs: number, message: string) {
  const ip = (await clientIp()) ?? "unknown";
  if (!rateLimit(`${key}:${ip}`, max, windowMs)) throw new AppError(message);
}

export const registerAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  await limit("register", 10, 60 * 60_000, "Too many sign-ups from your network. Please try again later.");
  const v = registerSchema.parse(formObject(fd));
  const exists = await db.one(`select 1 from users where lower(email) = $1`, [v.email]);
  if (exists) throw new AppError("An account with this email already exists. Try logging in.", "email");
  const verified = !emailEnabled();
  const user = await db.one<{ id: string }>(
    `insert into users (email, password_hash, full_name, email_verified_at)
     values ($1, $2, $3, case when $4::boolean then now() else null end) returning id`,
    [v.email, await hashPassword(v.password), v.full_name, verified],
  );
  if (!user) throw new Error("user insert failed");
  await audit(db, { businessId: null, actorId: user.id, action: "auth.register", entityType: "user", entityId: user.id });
  if (!verified) await sendVerificationEmail(user.id, v.email, v.full_name);
  await createSession(user.id);
  return { redirect: verified ? "/onboarding" : "/verify-email?sent=1" };
});

export const loginAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const o = formObject(fd);
  await limit("login", 30, 15 * 60_000, "Too many login attempts. Please wait 15 minutes.");
  if (!rateLimit(`login-acct:${(o.email ?? "").toLowerCase()}`, 10, 15 * 60_000)) {
    throw new AppError("Too many login attempts for this account. Please wait 15 minutes.");
  }
  const v = loginSchema.parse(o);
  const u = await db.one<{ id: string; password_hash: string; is_active: boolean }>(
    `select id, password_hash, is_active from users where lower(email) = $1`,
    [v.email],
  );
  // Hash anyway when the user doesn't exist so response time doesn't reveal registered emails.
  const ok = u ? await verifyPassword(v.password, u.password_hash) : (await hashPassword(v.password), false);
  if (!u || !ok) throw new AppError("Incorrect email or password.");
  if (!u.is_active) throw new AppError("This account is deactivated. Please contact your shop owner.");
  await createSession(u.id);
  return { redirect: safeNext(o.next) };
});

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

export const resendVerificationAction = safeAction(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.email_verified_at) redirect("/dashboard");
  await limit("verify", 5, 60 * 60_000, "Too many requests. Please try again later.");
  const r = await sendVerificationEmail(user.id, user.email, user.full_name);
  if (!r.sent) throw new AppError("We couldn't send the email right now. Please try again in a few minutes.");
  return { message: `Verification email sent to ${user.email}.` };
});

export const forgotPasswordAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  await limit("forgot", 5, 60 * 60_000, "Too many requests. Please try again later.");
  const email = emailSchema.parse(formObject(fd).email ?? "");
  if (!emailEnabled()) {
    throw new AppError("Password reset by email isn't enabled yet. Ask your shop owner to set a new password for you, or contact support.");
  }
  const u = await db.one<{ id: string; full_name: string; is_active: boolean }>(
    `select id, full_name, is_active from users where lower(email) = $1`,
    [email],
  );
  if (u?.is_active) await sendResetEmail(u.id, email, u.full_name);
  return { message: "If that email has an account, a reset link is on its way. Check your inbox and spam folder." };
});

export const resetPasswordAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  await limit("reset", 10, 60 * 60_000, "Too many attempts. Please try again later.");
  const v = resetSchema.parse(formObject(fd));
  const userId = await consumeAuthToken(v.token, "reset_password");
  if (!userId) throw new AppError("This reset link is invalid or has expired. Request a new one.");
  await db.q(`update users set password_hash = $2, email_verified_at = coalesce(email_verified_at, now()) where id = $1`, [
    userId,
    await hashPassword(v.password),
  ]);
  await db.q(`delete from sessions where user_id = $1`, [userId]);
  await audit(db, { businessId: null, actorId: userId, action: "auth.password_reset", entityType: "user", entityId: userId });
  await createSession(userId);
  return { redirect: "/dashboard?toast=password" };
});

export const changePasswordAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.email.endsWith(DEMO_EMAIL_DOMAIN)) throw new AppError("Passwords can't be changed in the demo workspace.");
  const v = changePasswordSchema.parse(formObject(fd));
  const row = await db.one<{ password_hash: string }>(`select password_hash from users where id = $1`, [user.id]);
  if (!row || !(await verifyPassword(v.current_password, row.password_hash))) {
    throw new AppError("Your current password is incorrect.", "current_password");
  }
  await db.q(`update users set password_hash = $2 where id = $1`, [user.id, await hashPassword(v.password)]);
  await revokeOtherSessions(user.id);
  await audit(db, { businessId: null, actorId: user.id, action: "auth.password_changed", entityType: "user", entityId: user.id });
  return { message: "Password updated. Other devices have been signed out." };
});

/**
 * One-time platform bootstrap: promotes the signed-in user to super admin when
 * ADMIN_SETUP_CODE matches and no super admin exists yet.
 */
export const claimSuperAdminAction = safeAction(async (_prev: ActionState, fd: FormData) => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await limit("admin-setup", 5, 60 * 60_000, "Too many attempts. Please try again later.");
  const expected = process.env.ADMIN_SETUP_CODE ?? "";
  const code = String(fd.get("code") ?? "").trim();
  if (expected.length < 16 || code !== expected) throw new AppError("That setup code is not valid.", "code");
  const allowed = superAdminEmails();
  if (allowed.length && !allowed.includes(user.email.toLowerCase())) {
    throw new AppError("This account's email is not on the platform owner list (SUPER_ADMIN_EMAILS).");
  }
  const existing = await db.one(`select 1 from users where platform_role = 'super_admin'`);
  if (existing) throw new AppError("A platform administrator already exists.");
  await db.q(`update users set platform_role = 'super_admin' where id = $1`, [user.id]);
  await audit(db, { businessId: null, actorId: user.id, action: "admin.bootstrap", entityType: "user", entityId: user.id });
  return { redirect: "/admin" };
});
