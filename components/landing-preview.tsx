"use client";

import { CheckCircle2, Clock, QrCode, Smartphone, Wrench } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "board", label: "Repair board" },
  { key: "tracking", label: "Customer tracking" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const BOARD: { title: string; tone: string; cards: { t: string; d: string; p?: string }[] }[] = [
  { title: "Received", tone: "bg-muted", cards: [{ t: "FT-000214", d: "iPhone 13 · Cracked screen" }, { t: "FT-000215", d: "Aspire 5 · No power" }] },
  { title: "Diagnosis", tone: "bg-info", cards: [{ t: "FT-000209", d: "Redmi Note 12 · Not charging", p: "High" }] },
  { title: "In progress", tone: "bg-info", cards: [{ t: "FT-000201", d: "Galaxy A54 · Battery" }, { t: "FT-000205", d: "IdeaPad 3 · Keyboard" }] },
  { title: "Ready", tone: "bg-accent", cards: [{ t: "FT-000198", d: "iPad 9 · Charging port" }] },
];

export function LandingPreview() {
  const [tab, setTab] = useState<TabKey>("dashboard");
  return (
    <div className="card overflow-hidden shadow-pop">
      <div className="flex items-center gap-3 border-b border-border bg-bg2 px-4 py-2.5">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
        </div>
        <div className="flex flex-1 justify-center gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                tab === t.key ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="hidden rounded border border-gold/30 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gold sm:inline">
          Sample data
        </span>
      </div>

      <div className="min-h-[340px] bg-bg p-4 sm:p-6">
        {tab === "dashboard" ? (
          <div className="animate-fade-in space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ["Pending", "6"],
                ["In progress", "4"],
                ["Ready for pickup", "3"],
                ["Today's revenue", "₱4,850"],
              ].map(([k, v]) => (
                <div key={k} className="card p-3">
                  <p className="text-[11px] text-muted">{k}</p>
                  <p className="num mt-1 text-lg font-semibold">{v}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-5">
              <div className="card p-4 md:col-span-3">
                <p className="text-[12px] font-medium">Revenue · last 14 days</p>
                <svg viewBox="0 0 300 90" className="mt-3 h-28 w-full" preserveAspectRatio="none" aria-hidden>
                  <defs>
                    <linearGradient id="lp" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.25" />
                      <stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M0 70 L23 62 L46 66 L69 48 L92 54 L115 40 L138 44 L161 30 L184 38 L207 26 L230 32 L253 18 L276 24 L300 12 L300 90 L0 90Z" fill="url(#lp)" />
                  <path d="M0 70 L23 62 L46 66 L69 48 L92 54 L115 40 L138 44 L161 30 L184 38 L207 26 L230 32 L253 18 L276 24 L300 12" fill="none" stroke="rgb(var(--accent))" strokeWidth="2" />
                </svg>
              </div>
              <div className="card p-4 md:col-span-2">
                <p className="text-[12px] font-medium">Recent repairs</p>
                <ul className="mt-3 space-y-2.5 text-[12px]">
                  {[
                    ["FT-000215", "Aspire 5", "Received", "text-muted"],
                    ["FT-000209", "Redmi Note 12", "Diagnosis", "text-info"],
                    ["FT-000201", "Galaxy A54", "In progress", "text-info"],
                    ["FT-000198", "iPad 9", "Ready", "text-accent"],
                  ].map(([t, d, s, c]) => (
                    <li key={t} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        <span className="font-mono text-muted">{t}</span> · {d}
                      </span>
                      <span className={cn("shrink-0 font-medium", c)}>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "board" ? (
          <div className="grid animate-fade-in grid-cols-2 gap-3 md:grid-cols-4">
            {BOARD.map((col) => (
              <div key={col.title} className="rounded-lg border border-border bg-bg2/60 p-2.5">
                <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium">
                  <span className={cn("h-1.5 w-1.5 rounded-full", col.tone)} />
                  {col.title}
                  <span className="ml-auto text-muted">{col.cards.length}</span>
                </p>
                <div className="space-y-2">
                  {col.cards.map((c) => (
                    <div key={c.t} className="card p-2.5 text-[12px]">
                      <p className="font-mono text-[11px] text-muted">{c.t}</p>
                      <p className="mt-0.5">{c.d}</p>
                      {c.p ? <span className="mt-1.5 inline-block rounded bg-warn/10 px-1.5 text-[10px] text-warn">{c.p}</span> : null}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === "tracking" ? (
          <div className="mx-auto max-w-sm animate-fade-in">
            <div className="card p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-bg2">
                  <Smartphone className="h-5 w-5 text-muted" />
                </div>
                <div>
                  <p className="text-[13px] font-semibold">Galaxy A54</p>
                  <p className="font-mono text-[11px] text-muted">FT-000201</p>
                </div>
                <span className="ml-auto rounded-md bg-info/10 px-2 py-0.5 text-[11px] font-medium text-info">In progress</span>
              </div>
              <ol className="mt-5 space-y-3 text-[12px]">
                {[
                  [CheckCircle2, "Received", "Dec 4, 10:12 AM", "text-accent"],
                  [CheckCircle2, "Diagnosis complete — battery replacement", "Dec 4, 2:40 PM", "text-accent"],
                  [Wrench, "Repair in progress", "Dec 5, 9:05 AM", "text-info"],
                  [Clock, "Estimated ready Dec 6", "", "text-muted"],
                ].map(([Icon, t, d, c], i) => {
                  const I = Icon as typeof Clock;
                  return (
                    <li key={i} className="flex gap-2.5">
                      <I className={cn("mt-0.5 h-4 w-4 shrink-0", c as string)} />
                      <div>
                        <p>{t as string}</p>
                        {d ? <p className="text-[11px] text-muted">{d as string}</p> : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-[12px]">
                <span className="text-muted">Remaining balance</span>
                <span className="num font-semibold">₱1,200.00</span>
              </div>
            </div>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted">
              <QrCode className="h-3.5 w-3.5" /> Opened by scanning the QR code on the repair ticket — no login needed
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
