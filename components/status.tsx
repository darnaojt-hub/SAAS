import { Badge } from "@/components/ui";
import { PRIORITY_LABEL, PRIORITY_TONE, STATUS_LABEL, STATUS_TONE, type Priority, type RepairStatus } from "@/lib/constants";

export function StatusBadge({ status }: { status: string }) {
  const s = status as RepairStatus;
  return (
    <Badge tone={STATUS_TONE[s] ?? "neutral"}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS_LABEL[s] ?? status}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const p = priority as Priority;
  if (p === "normal") return <span className="text-xs text-muted">Normal</span>;
  return <Badge tone={PRIORITY_TONE[p] ?? "neutral"}>{PRIORITY_LABEL[p] ?? priority}</Badge>;
}
