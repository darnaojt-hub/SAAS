"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const peso = (n: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(n);

type TooltipPayload = { value?: number | string; payload?: Record<string, unknown> }[];

function Tip({ active, payload, label, money }: { active?: boolean; payload?: TooltipPayload; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0]?.value ?? 0);
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-pop">
      <p className="text-muted">{label}</p>
      <p className="num mt-0.5 font-semibold text-fg">{money ? peso(v) : v}</p>
    </div>
  );
}

export function RevenueChart({ data }: { data: { label: string; value: number }[] }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  if (total === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center text-[13px] text-muted">
        No payments recorded in this period yet.
      </div>
    );
  }
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity={0.22} />
              <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgb(var(--border))" strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "rgb(var(--muted))", fontSize: 11 }} minTickGap={24} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: "rgb(var(--muted))", fontSize: 11 }}
            tickFormatter={(v: number) => (v >= 1000 ? `₱${Math.round(v / 1000)}k` : `₱${v}`)}
          />
          <Tooltip content={<Tip money />} cursor={{ stroke: "rgb(var(--border))" }} />
          <Area type="monotone" dataKey="value" stroke="rgb(var(--accent))" strokeWidth={2} fill="url(#rev)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  received: "rgb(var(--muted))",
  under_diagnosis: "rgb(var(--info))",
  awaiting_approval: "rgb(var(--gold))",
  awaiting_parts: "rgb(var(--warn))",
  in_progress: "rgb(var(--info))",
  quality_testing: "rgb(var(--info))",
  ready_for_pickup: "rgb(var(--accent))",
  released: "rgb(var(--muted))",
  cancelled: "rgb(var(--muted))",
  unrepairable: "rgb(var(--danger))",
};

export function StatusChart({ data }: { data: { key: string; label: string; value: number }[] }) {
  const rows = data.filter((d) => d.value > 0);
  if (!rows.length) {
    return <div className="flex h-[240px] items-center justify-center text-[13px] text-muted">No repair orders yet.</div>;
  }
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="label"
            width={118}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "rgb(var(--muted))", fontSize: 11.5 }}
          />
          <Tooltip content={<Tip />} cursor={{ fill: "rgb(var(--bg2))" }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0] as [number, number, number, number]} barSize={14}>
            {rows.map((r) => (
              <Cell key={r.key} fill={STATUS_COLORS[r.key] ?? "rgb(var(--muted))"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
