"use server";

import { revalidatePath } from "next/cache";
import { AppError, safeAction, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { tx } from "@/lib/db";
import { peso } from "@/lib/format";
import { notifyShop } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";

const TOKEN_RE = /^[a-z0-9]{8,32}$/;

/** Public: the customer approves or declines the pending estimate from the tracking page. */
export const respondApprovalAction = safeAction(async (token: string, _prev: ActionState, fd: FormData) => {
  if (!TOKEN_RE.test(token)) throw new AppError("Invalid tracking link.");
  const ip = (await clientIp()) ?? "unknown";
  if (!rateLimit(`approve:${ip}`, 20, 60 * 60_000)) throw new AppError("Too many requests. Please try again later.");
  const raw = fd.get("decision");
  const decision = raw === "approve" ? "approved" : raw === "decline" ? "declined" : null;
  if (!decision) throw new AppError("Choose approve or decline.");

  const result = await tx(async (d) => {
    const o = await d.one<{ id: string; business_id: string; status: string; ticket_number: string }>(
      `select id, business_id, status, ticket_number from repair_orders where tracking_token = $1 and archived_at is null for update`,
      [token],
    );
    if (!o) throw new AppError("Repair not found.");
    const a = await d.one<{ id: string; amount: number }>(
      `select id, amount::float8 as amount from repair_approvals
        where repair_order_id = $1 and status = 'pending' order by requested_at desc limit 1 for update`,
      [o.id],
    );
    if (!a) throw new AppError("There's no estimate waiting for your response.");
    await d.q(`update repair_approvals set status = $2, responded_at = now(), response_ip = $3 where id = $1`, [a.id, decision, ip]);
    const nextStatus = decision === "approved" && o.status === "awaiting_approval" ? "in_progress" : o.status;
    await d.q(`update repair_orders set approval_status = $2, status = $3 where id = $1`, [o.id, decision, nextStatus]);
    await d.q(
      `insert into repair_status_history (business_id, repair_order_id, from_status, to_status, note, is_customer_visible)
       values ($1, $2, $3, $4, $5, true)`,
      [
        o.business_id,
        o.id,
        o.status,
        nextStatus,
        decision === "approved" ? `Customer approved the estimate of ${peso(a.amount)}` : `Customer declined the estimate of ${peso(a.amount)}`,
      ],
    );
    await notifyShop(d, o.business_id, {
      type: `approval.${decision}`,
      title: `${o.ticket_number}: estimate ${decision}`,
      body: `The customer ${decision} the ${peso(a.amount)} estimate.`,
      link: `/dashboard/repairs/${o.id}`,
    });
    await audit(d, { businessId: o.business_id, actorId: null, action: `approval.${decision}`, entityType: "repair_order", entityId: o.id, details: { amount: a.amount } });
    return decision;
  });

  revalidatePath(`/track/${token}`);
  return {
    message:
      result === "approved"
        ? "Thank you! The shop will proceed with the repair."
        : "Got it. The shop has been notified and will contact you about your device.",
  };
});
