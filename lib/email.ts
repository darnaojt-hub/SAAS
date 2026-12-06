// Transactional email through Resend's HTTP API. Optional: when RESEND_API_KEY
// and EMAIL_FROM are not set, email features degrade gracefully (see README).
export function emailEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function sendEmail(opts: { to: string; subject: string; text: string; actionUrl?: string; actionLabel?: string }) {
  if (!emailEnabled()) return { sent: false as const, reason: "not_configured" };
  const paragraphs = opts.text
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;line-height:1.55">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");
  const button = opts.actionUrl
    ? `<p style="margin:22px 0"><a href="${escapeHtml(opts.actionUrl)}" style="background:#22C55E;color:#09090B;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(opts.actionLabel ?? "Open")}</a></p>`
    : "";
  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#18181B;max-width:520px;margin:0 auto;padding:24px">
    <p style="font-weight:700;font-size:16px;margin:0 0 18px">FixTrack</p>${paragraphs}${button}
    <p style="color:#71717A;font-size:12px;margin-top:28px">You received this email because of activity on FixTrack.</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [opts.to],
        subject: opts.subject,
        text: opts.actionUrl ? `${opts.text}\n\n${opts.actionUrl}` : opts.text,
        html,
      }),
    });
    if (!res.ok) {
      console.error("[email] send failed", res.status, await res.text().catch(() => ""));
      return { sent: false as const, reason: "provider_error" };
    }
    return { sent: true as const };
  } catch (err) {
    console.error("[email] send error", err);
    return { sent: false as const, reason: "network_error" };
  }
}
