import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-7 w-7", className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#09090B" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#D4AF37" strokeOpacity="0.55" />
      <path d="M9 9h12.5M9 9v14M9 15.5h8" stroke="#FAFAFA" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <circle cx="22.5" cy="21.5" r="3.2" fill="#22C55E" />
    </svg>
  );
}

export function Logo({ compact = false, href = "/" }: { compact?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2" aria-label="FixTrack home">
      <LogoMark />
      {!compact ? <span className="text-[15px] font-semibold tracking-tight text-fg">FixTrack</span> : null}
    </Link>
  );
}
