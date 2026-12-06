import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";

export const SESSION_COOKIE = "ft_session";
const SESSION_DAYS = 30;

export function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

/** Short, URL-safe, unambiguous token for public tracking links (~62 bits). */
export function trackingToken(len = 12): string {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[bytes[i]! % alphabet.length];
  return out;
}

// ---------------------------------------------------------------------------
// Passwords (scrypt, per-user salt)
// ---------------------------------------------------------------------------
const N = 16384, R = 8, P = 1, KEYLEN = 64;

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, keyB64] = parts as [string, string, string, string, string, string];
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), Number(n), Number(r), Number(p));
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// ---------------------------------------------------------------------------
// Sessions (opaque random token in an httpOnly cookie, SHA-256 stored server-side)
// ---------------------------------------------------------------------------
export type SessionUser = {
  id: string;
  email: string;
  full_name: string;
  platform_role: "user" | "super_admin";
  email_verified_at: Date | null;
  is_active: boolean;
};

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return h.get("x-real-ip");
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 200) return null;
  const user = await db.one<SessionUser>(
    `select u.id, u.email, u.full_name, u.platform_role, u.email_verified_at, u.is_active
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  );
  if (!user || !user.is_active) return null;
  return user;
});

export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  const h = await headers();
  await db.q(
    `insert into sessions (user_id, token_hash, expires_at, ip, user_agent)
     values ($1, $2, now() + make_interval(days => $3), $4, $5)`,
    [userId, sha256(token), SESSION_DAYS, await clientIp(), (h.get("user-agent") ?? "").slice(0, 300)],
  );
  await db.q(`update users set last_login_at = now() where id = $1`, [userId]);
  await db.q(`delete from sessions where user_id = $1 and expires_at < now()`, [userId]);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * SESSION_DAYS,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.q(`delete from sessions where token_hash = $1`, [sha256(token)]);
  store.delete(SESSION_COOKIE);
}

/** Revoke every session of a user except the current one (after a password change). */
export async function revokeOtherSessions(userId: string): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value ?? "";
  await db.q(`delete from sessions where user_id = $1 and token_hash <> $2`, [userId, sha256(token)]);
}

export function superAdminEmails(): string[] {
  return (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
