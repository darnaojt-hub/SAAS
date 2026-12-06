import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/client";
import { Logo } from "@/components/logo";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(50%_60%_at_50%_0%,rgb(var(--accent)/0.08),transparent)]" />
      <header className="relative flex h-16 items-center justify-between px-5">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-start justify-center px-5 pb-16 pt-6 sm:pt-12">
        <div className="w-full max-w-[400px]">
          <div className="card p-6 shadow-pop sm:p-8">
            <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
            {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
            <div className="mt-6">{children}</div>
          </div>
          {footer ? <div className="mt-5 text-center text-[13px] text-muted">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}
