"use client";

import { Check, Copy, Moon, Printer, Sun } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster as Sonner, toast } from "sonner";
import { buttonClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "!bg-card !text-fg !border !border-border !shadow-pop !rounded-xl !text-[13px]",
          description: "!text-muted",
        },
      }}
    />
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(true);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button
      type="button"
      aria-label="Toggle color theme"
      className={buttonClass("ghost", "icon", className)}
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("ft-theme", next ? "dark" : "light");
        } catch {}
        setDark(next);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass("outline", "sm", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success("Copied to clipboard");
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Couldn't copy — select and copy manually");
        }
      }}
    >
      {copied ? <Check /> : <Copy />}
      {label}
    </button>
  );
}

export function PrintButton({ label = "Print", auto = false }: { label?: string; auto?: boolean }) {
  useEffect(() => {
    if (auto) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [auto]);
  return (
    <button type="button" className={buttonClass("primary", "sm")} onClick={() => window.print()}>
      <Printer />
      {label}
    </button>
  );
}

/** Shows a toast for ?toast=… after a redirect, then removes the param. */
export function FlashToast({ messages }: { messages: Record<string, string> }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const key = sp.get("toast");
  const denied = sp.get("denied");
  useEffect(() => {
    if (!key && !denied) return;
    if (denied) toast.error("You don't have access to that page.");
    if (key && messages[key]) toast.success(messages[key]);
    // Use the router's pathname (not window.location, which can still be the previous
    // page mid-navigation) and replaceState, so the cleanup can never undo a navigation.
    const next = new URLSearchParams(sp.toString());
    next.delete("toast");
    next.delete("denied");
    const qs = next.toString();
    window.history.replaceState(null, "", `${pathname}${qs ? `?${qs}` : ""}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, denied, pathname]);
  return null;
}

/** Reads an image file into a size-limited data URL stored in a hidden input. */
export function LogoInput({ name, initial }: { name: string; initial?: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-4">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-bg2">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Logo preview" className="h-full w-full object-contain" />
        ) : (
          <span className="text-xs text-muted">Logo</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <input type="hidden" name={name} value={value} />
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="block w-full text-[13px] text-muted file:mr-3 file:rounded-lg file:border file:border-border file:bg-bg2 file:px-3 file:py-1.5 file:text-[13px] file:text-fg hover:file:bg-border/60"
          onChange={(e) => {
            const file = e.target.files?.[0];
            setError(null);
            if (!file) return;
            if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
              setError("Use a PNG, JPG or WebP image.");
              return;
            }
            if (file.size > 250 * 1024) {
              setError("Keep the logo under 250 KB.");
              return;
            }
            const reader = new FileReader();
            reader.onload = () => setValue(String(reader.result));
            reader.readAsDataURL(file);
          }}
        />
        <div className="mt-1 flex items-center gap-3 text-xs">
          <span className="text-muted">PNG, JPG or WebP, up to 250 KB.</span>
          {value ? (
            <button type="button" className="text-danger hover:underline" onClick={() => setValue("")}>
              Remove
            </button>
          ) : null}
        </div>
        {error ? <p className="mt-1 text-xs text-danger">{error}</p> : null}
      </div>
    </div>
  );
}

/** Auto-fills a slug field from a name field until the user edits the slug. */
export function SlugField({ nameField, defaultValue, prefix }: { nameField: string; defaultValue?: string; prefix: string }) {
  const [slug, setSlug] = useState(defaultValue ?? "");
  const [touched, setTouched] = useState(Boolean(defaultValue));
  useEffect(() => {
    const el = document.querySelector<HTMLInputElement>(`input[name="${nameField}"]`);
    if (!el) return;
    const handler = () => {
      if (touched) return;
      setSlug(
        el.value
          .toLowerCase()
          .normalize("NFKD")
          .replace(/[̀-ͯ]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 48),
      );
    };
    el.addEventListener("input", handler);
    return () => el.removeEventListener("input", handler);
  }, [nameField, touched]);
  return (
    <div className="flex items-stretch overflow-hidden rounded-lg border border-border bg-card focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/20">
      <span className="flex items-center border-r border-border bg-bg2 px-3 text-[13px] text-muted">{prefix}</span>
      <input
        name="slug"
        value={slug}
        onChange={(e) => {
          setTouched(true);
          setSlug(e.target.value.toLowerCase());
        }}
        className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-fg outline-none"
        placeholder="your-shop"
        autoComplete="off"
      />
    </div>
  );
}

export function Tabs({
  tabs,
  className,
}: {
  tabs: { key: string; label: ReactNode; content: ReactNode }[];
  className?: string;
}) {
  const [active, setActive] = useState(tabs[0]?.key);
  return (
    <div className={className}>
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border border-border bg-bg2 p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActive(t.key)}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
              active === t.key ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.find((t) => t.key === active)?.content}
    </div>
  );
}
