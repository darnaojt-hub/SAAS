import { randomToken, sha256 } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { baseUrl } from "@/lib/url";

type Kind = "verify_email" | "reset_password";

export async function createAuthToken(userId: string, kind: Kind, ttlMinutes: number): Promise<string> {
  const token = randomToken(32);
  await db.q(`update auth_tokens set used_at = now() where user_id = $1 and kind = $2 and used_at is null`, [userId, kind]);
  await db.q(
    `insert into auth_tokens (user_id, kind, token_hash, expires_at) values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [userId, kind, sha256(token), ttlMinutes],
  );
  return token;
}

/** Marks the token used and returns its user id, or null if invalid/expired/used. */
export async function consumeAuthToken(token: string, kind: Kind): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const r = await db.one<{ user_id: string }>(
    `update auth_tokens set used_at = now()
      where token_hash = $1 and kind = $2 and used_at is null and expires_at > now()
      returning user_id`,
    [sha256(token), kind],
  );
  return r?.user_id ?? null;
}

export async function sendVerificationEmail(userId: string, email: string, name: string) {
  const token = await createAuthToken(userId, "verify_email", 60 * 24);
  const url = `${await baseUrl()}/api/auth/verify?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: email,
    subject: "Verify your FixTrack email",
    text: `Hi ${name},\n\nConfirm your email address to finish setting up your FixTrack account. This link expires in 24 hours.`,
    actionUrl: url,
    actionLabel: "Verify email",
  });
}

export async function sendResetEmail(userId: string, email: string, name: string) {
  const token = await createAuthToken(userId, "reset_password", 60);
  const url = `${await baseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: email,
    subject: "Reset your FixTrack password",
    text: `Hi ${name},\n\nWe received a request to reset your password. This link expires in 1 hour. If you didn't ask for this, you can ignore this email.`,
    actionUrl: url,
    actionLabel: "Reset password",
  });
}
