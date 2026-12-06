import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logoutAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Account suspended" };
export const dynamic = "force-dynamic";

export default async function SuspendedPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const b = await db.one<{ name: string; status: string; suspended_reason: string | null }>(
    `select b.name, b.status, b.suspended_reason from business_members m join businesses b on b.id = m.business_id where m.user_id = $1`,
    [user.id],
  );
  if (!b || b.status !== "suspended") redirect("/dashboard");
  return (
    <AuthCard title="Workspace suspended" subtitle={b.name}>
      <div className="space-y-4 text-sm text-muted">
        <p>Access to this workspace has been suspended by the FixTrack team. Your records have not been deleted.</p>
        {b.suspended_reason ? <p className="rounded-lg border border-border bg-bg2 p-3 text-fg">{b.suspended_reason}</p> : null}
        <p>Please contact FixTrack support to restore access.</p>
        <form action={logoutAction}>
          <button type="submit" className="text-[13px] text-fg underline">
            Log out
          </button>
        </form>
      </div>
    </AuthCard>
  );
}
