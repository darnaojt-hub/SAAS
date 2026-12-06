"use client";

import {
  BarChart3,
  Bell,
  Building2,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Tags,
  UserCog,
  Users,
  Wallet,
  Wrench,
  X,
  HardHat,
  Inbox,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ThemeToggle } from "@/components/client";
import { Logo } from "@/components/logo";
import { cn, initials } from "@/lib/utils";

const ICONS = {
  overview: LayoutDashboard,
  repairs: Wrench,
  customers: Users,
  technicians: HardHat,
  transactions: Wallet,
  expenses: Receipt,
  reports: BarChart3,
  notifications: Bell,
  team: UserCog,
  settings: Settings,
  subscription: CreditCard,
  support: LifeBuoy,
  admin: ShieldCheck,
  businesses: Building2,
  plans: Tags,
  announcements: Megaphone,
  audit: ScrollText,
  payments: CreditCard,
  inbox: Inbox,
} as const;

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; exact?: boolean };
export type NavSection = { title: string; items: NavItem[] };

export function AppShell({
  sections,
  user,
  orgName,
  orgSubtitle,
  logoutAction,
  banner,
  children,
}: {
  sections: NavSection[];
  user: { name: string; email: string };
  orgName: string;
  orgSubtitle?: string;
  logoutAction: () => Promise<void>;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("ft-sidebar") === "collapsed");
    } catch {}
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("ft-sidebar", c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
  };

  const isActive = (it: NavItem) =>
    it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/");

  const nav = (compact: boolean) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {sections.map((s) => (
        <div key={s.title}>
          {!compact ? <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-muted/80">{s.title}</p> : <div className="mx-2 mb-2 border-t border-border" />}
          <ul className="space-y-0.5">
            {s.items.map((it) => {
              const Icon = ICONS[it.icon];
              const active = isActive(it);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    title={compact ? it.label : undefined}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] transition-colors",
                      active ? "bg-bg2 font-medium text-fg" : "text-muted hover:bg-bg2/70 hover:text-fg",
                      compact && "justify-center",
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", active ? "text-accent" : "text-muted group-hover:text-fg")} />
                    {!compact ? <span className="flex-1 truncate">{it.label}</span> : null}
                    {!compact && it.badge ? (
                      <span className="num rounded-md bg-accent/15 px-1.5 text-[11px] font-medium text-accent">{it.badge > 99 ? "99+" : it.badge}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const footer = (compact: boolean) => (
    <div className="border-t border-border p-3">
      <div className={cn("flex items-center gap-2.5", compact && "flex-col")}>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold/15 text-xs font-semibold text-gold">
          {initials(user.name)}
        </div>
        {!compact ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-fg">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
        ) : null}
        <form action={logoutAction}>
          <button type="submit" title="Log out" className="rounded-md p-1.5 text-muted hover:bg-bg2 hover:text-fg" aria-label="Log out">
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );

  const header = (compact: boolean) => (
    <div className={cn("flex h-14 items-center gap-2 border-b border-border px-4", compact && "justify-center px-2")}>
      <Logo compact={compact} />
      {!compact ? (
        <div className="ml-1 min-w-0 border-l border-border pl-3">
          <p className="truncate text-[13px] font-medium text-fg">{orgName}</p>
          {orgSubtitle ? <p className="truncate text-[11px] text-muted">{orgSubtitle}</p> : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-bg2 transition-[width] duration-200 lg:flex",
          collapsed ? "w-[64px]" : "w-[248px]",
        )}
      >
        {header(collapsed)}
        {nav(collapsed)}
        <button
          type="button"
          onClick={toggle}
          className="mx-3 mb-2 flex items-center justify-center gap-2 rounded-lg py-1.5 text-xs text-muted hover:bg-bg/60 hover:text-fg"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
        </button>
        {footer(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[272px] animate-fade-in flex-col border-r border-border bg-bg2">
            <div className="flex items-center justify-between pr-2">
              <div className="flex-1">{header(false)}</div>
              <button type="button" onClick={() => setMobileOpen(false)} className="rounded-md p-2 text-muted" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav(false)}
            {footer(false)}
          </aside>
        </div>
      ) : null}

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[64px]" : "lg:pl-[248px]")}>
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-bg/80 px-4 backdrop-blur lg:px-8">
          <button
            type="button"
            className="-ml-1 rounded-md p-2 text-muted hover:bg-bg2 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="lg:hidden">
            <Logo compact />
          </div>
          <div className="flex-1" />
          <ThemeToggle />
        </header>
        {banner}
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
