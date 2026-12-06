import type { Db } from "@/lib/db";
import { emailEnabled, sendEmail } from "@/lib/email";

/** In-app notification visible to everyone in the business (inside a tenant transaction). */
export async function notifyShop(
  d: Db,
  businessId: string,
  n: { type: string; title: string; body?: string; link?: string; userId?: string | null },
) {
  await d.q(
    `insert into notifications (business_id, user_id, type, title, body, link) values ($1, $2, $3, $4, $5, $6)`,
    [businessId, n.userId ?? null, n.type, n.title, n.body ?? null, n.link ?? null],
  );
}

/** Best-effort customer email. Never throws; returns whether it was sent. */
export async function emailCustomer(opts: {
  to: string | null | undefined;
  shopName: string;
  subject: string;
  text: string;
  trackingUrl?: string;
}): Promise<boolean> {
  if (!opts.to || !emailEnabled()) return false;
  const r = await sendEmail({
    to: opts.to,
    subject: `${opts.shopName}: ${opts.subject}`,
    text: opts.text,
    actionUrl: opts.trackingUrl,
    actionLabel: "Track your repair",
  });
  return r.sent;
}
