"use client";

import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";

type FeatureRow = { key: string; label: string; available: boolean };

const peso = (n: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(n);

export function BillingToggle({ annual, onChange }: { annual: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-bg2 p-1 text-[13px]">
      {[false, true].map((a) => (
        <button
          key={String(a)}
          type="button"
          onClick={() => onChange(a)}
          className={cn("rounded-md px-3 py-1.5 font-medium transition-colors", annual === a ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg")}
        >
          {a ? "Annual · 2 months free" : "Monthly"}
        </button>
      ))}
    </div>
  );
}

export function PricingTable({ plans, rows, ctaHref }: { plans: Plan[]; rows: FeatureRow[]; ctaHref: string }) {
  const [annual, setAnnual] = useState(false);
  return (
    <div>
      <div className="mb-8 flex justify-center">
        <BillingToggle annual={annual} onChange={setAnnual} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((p) => {
          const featured = p.code === "professional";
          return (
            <div
              key={p.code}
              className={cn("card relative flex flex-col p-6", featured && "border-gold/50 shadow-[0_0_0_1px_rgb(var(--gold)/0.35)]")}
            >
              {featured ? (
                <span className="absolute -top-2.5 left-6 rounded-md bg-gold px-2 py-0.5 text-[11px] font-semibold text-black">Most popular</span>
              ) : null}
              <p className="text-sm font-semibold text-fg">{p.name}</p>
              <p className="mt-1 text-[13px] text-muted">{p.description}</p>
              <p className="mt-5 flex items-baseline gap-1">
                <span className="num text-3xl font-semibold tracking-tight text-fg">{peso(annual ? p.price_annual : p.price_monthly)}</span>
                <span className="text-[13px] text-muted">/{annual ? "year" : "month"}</span>
              </p>
              <ul className="mt-5 space-y-2 text-[13px] text-fg">
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  {p.max_orders_per_month ? `${p.max_orders_per_month} repair orders / month` : "Unlimited repair orders (fair use)"}
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  {p.max_users === 1 ? "1 user account" : `Up to ${p.max_users} user accounts`}
                </li>
                {rows.map((r) => {
                  const has = p.features.includes(r.key);
                  return (
                    <li key={r.key} className={cn("flex gap-2", !has && "text-muted/70")}>
                      {has ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <Minus className="mt-0.5 h-4 w-4 shrink-0" />}
                      <span>
                        {r.label}
                        {has && !r.available ? (
                          <span className="ml-1.5 rounded border border-border px-1 py-px text-[10px] uppercase tracking-wide text-muted">Soon</span>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-6 flex-1" />
              <Link href={ctaHref} className={buttonClass(featured ? "primary" : "outline", "md", "w-full")}>
                Start 14-day free trial
              </Link>
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-center text-xs text-muted">
        Prices in Philippine Peso. Every new shop starts with a 14-day trial of Professional features — no credit card required.
      </p>
    </div>
  );
}
