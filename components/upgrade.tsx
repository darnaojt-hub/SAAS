import { Lock } from "lucide-react";
import { LinkButton } from "@/components/ui";

export function UpgradeCard({ feature, isOwner }: { feature: string; isOwner: boolean }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 text-gold">
        <Lock className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-fg">{feature} is on the Professional plan</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted">Upgrade to unlock expenses, profit summaries, sales reports and more.</p>
      {isOwner ? (
        <LinkButton href="/dashboard/subscription" variant="gold" className="mt-5">
          View plans
        </LinkButton>
      ) : null}
    </div>
  );
}
