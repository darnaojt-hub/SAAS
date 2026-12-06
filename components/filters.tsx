"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const RANGES = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "month", label: "This month" },
  { key: "custom", label: "Custom range" },
];

function useParamNav() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const push = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page");
    start(() => router.push(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false }));
  };
  return { sp, push, pending };
}

export function RangeFilter({ value, from, to }: { value: string; from: string; to: string }) {
  const { push, pending } = useParamNav();
  const [custom, setCustom] = useState(value === "custom");
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-60")}>
      <select
        aria-label="Date range"
        className="field h-9 w-auto py-1.5 pr-8"
        defaultValue={value}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "custom") setCustom(true);
          else {
            setCustom(false);
            push({ range: v, from: null, to: null });
          }
        }}
      >
        {RANGES.map((r) => (
          <option key={r.key} value={r.key}>
            {r.label}
          </option>
        ))}
      </select>
      {custom ? (
        <>
          <input type="date" aria-label="From" className="field h-9 w-auto py-1.5" value={f} onChange={(e) => setF(e.target.value)} />
          <span className="text-xs text-muted">to</span>
          <input type="date" aria-label="To" className="field h-9 w-auto py-1.5" value={t} onChange={(e) => setT(e.target.value)} />
          <button
            type="button"
            className="h-9 rounded-lg border border-border px-3 text-[13px] font-medium text-fg hover:bg-bg2"
            onClick={() => push({ range: "custom", from: f, to: t })}
          >
            Apply
          </button>
        </>
      ) : null}
    </div>
  );
}

export function SearchBox({ placeholder = "Search…", param = "q" }: { placeholder?: string; param?: string }) {
  const { sp, push, pending } = useParamNav();
  const [v, setV] = useState(sp.get(param) ?? "");
  return (
    <form
      className="relative min-w-[200px] flex-1 sm:max-w-xs"
      onSubmit={(e) => {
        e.preventDefault();
        push({ [param]: v.trim() || null });
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if ((sp.get(param) ?? "") !== v.trim()) push({ [param]: v.trim() || null });
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn("field h-9 pl-9", pending && "opacity-60")}
      />
    </form>
  );
}

export function ParamSelect({
  param,
  options,
  label,
  allLabel = "All",
}: {
  param: string;
  options: { value: string; label: string }[];
  label: string;
  allLabel?: string;
}) {
  const { sp, push, pending } = useParamNav();
  return (
    <select
      aria-label={label}
      className={cn("field h-9 w-auto py-1.5 pr-8", pending && "opacity-60")}
      value={sp.get(param) ?? ""}
      onChange={(e) => push({ [param]: e.target.value || null })}
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function ParamDate({ param, label }: { param: string; label: string }) {
  const { sp, push, pending } = useParamNav();
  return (
    <label className={cn("flex items-center gap-1.5 text-xs text-muted", pending && "opacity-60")}>
      {label}
      <input type="date" className="field h-9 w-auto py-1.5" defaultValue={sp.get(param) ?? ""} onChange={(e) => push({ [param]: e.target.value || null })} />
    </label>
  );
}

export function SegmentLinks({ param, options, value }: { param: string; options: { value: string; label: ReactNode }[]; value: string }) {
  const { push } = useParamNav();
  return (
    <div className="inline-flex rounded-lg border border-border bg-bg2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => push({ [param]: o.value })}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium [&_svg]:size-3.5",
            value === o.value ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
