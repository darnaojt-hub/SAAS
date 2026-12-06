"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { moveRepairAction } from "@/actions/repairs";
import { STATUS_LABEL, type RepairStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type KanbanCard = {
  id: string;
  ticket_number: string;
  device: string;
  customer: string;
  priority: string;
  technician: string | null;
  due: string | null;
  overdue: boolean;
  status: string;
};

const DOT: Record<string, string> = {
  received: "bg-muted",
  under_diagnosis: "bg-info",
  awaiting_approval: "bg-gold",
  awaiting_parts: "bg-warn",
  in_progress: "bg-info",
  quality_testing: "bg-info",
  ready_for_pickup: "bg-accent",
};

export function KanbanBoard({ columns, cards }: { columns: RepairStatus[]; cards: KanbanCard[] }) {
  const router = useRouter();
  const [items, setItems] = useState(cards);
  const [over, setOver] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const move = (id: string, status: RepairStatus) => {
    const card = items.find((c) => c.id === id);
    if (!card || card.status === status) return;
    const prev = items;
    setItems((xs) => xs.map((c) => (c.id === id ? { ...c, status } : c)));
    start(async () => {
      const r = await moveRepairAction(id, status);
      if (r.ok) {
        toast.success(r.message ?? "Moved");
        router.refresh();
      } else {
        setItems(prev);
        toast.error(r.message ?? "Couldn't move this repair");
      }
    });
  };

  return (
    <div className={cn("-mx-4 overflow-x-auto px-4 pb-4 lg:-mx-8 lg:px-8", pending && "cursor-progress")}>
      <div className="flex min-w-max gap-3">
        {columns.map((col) => {
          const colCards = items.filter((c) => c.status === col);
          return (
            <div
              key={col}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col);
              }}
              onDragLeave={() => setOver((o) => (o === col ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData("text/plain");
                if (id) move(id, col);
              }}
              className={cn(
                "flex w-[264px] shrink-0 flex-col rounded-xl border border-border bg-bg2/60 transition-colors",
                over === col && "border-accent/50 bg-accent/5",
              )}
            >
              <div className="flex items-center gap-2 px-3 py-2.5 text-[13px] font-medium text-fg">
                <span className={cn("h-2 w-2 rounded-full", DOT[col] ?? "bg-muted")} />
                {STATUS_LABEL[col]}
                <span className="num ml-auto text-xs text-muted">{colCards.length}</span>
              </div>
              <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-2">
                {colCards.map((c) => (
                  <Link
                    key={c.id}
                    href={`/dashboard/repairs/${c.id}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    className="card block cursor-grab p-3 text-[13px] transition-shadow hover:shadow-pop active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11.5px] text-muted">{c.ticket_number}</span>
                      {c.priority === "urgent" || c.priority === "high" ? (
                        <span
                          className={cn(
                            "rounded px-1.5 text-[10.5px] font-medium",
                            c.priority === "urgent" ? "bg-danger/10 text-danger" : "bg-warn/10 text-warn",
                          )}
                        >
                          {c.priority === "urgent" ? "Urgent" : "High"}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 font-medium text-fg">{c.device}</p>
                    <p className="truncate text-xs text-muted">{c.customer}</p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span className="truncate">{c.technician ?? "Unassigned"}</span>
                      {c.due ? <span className={c.overdue ? "text-danger" : ""}>{c.due}</span> : null}
                    </div>
                  </Link>
                ))}
                {colCards.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border py-6 text-xs text-muted">
                    Drop here
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
