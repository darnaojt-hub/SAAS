import { Clock, Mail, MapPin, Phone, Search } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ThemeToggle } from "@/components/client";
import { LogoMark } from "@/components/logo";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type Shop = {
  name: string;
  slug: string;
  address: string | null;
  contact_number: string | null;
  email: string | null;
  category: string | null;
  operating_hours: string | null;
  logo_data: string | null;
};

async function getShop(slug: string) {
  if (!/^[a-z0-9-]{3,48}$/.test(slug)) return null;
  return db.one<Shop>(
    `select name, slug, address, contact_number, email, category, operating_hours, logo_data
       from businesses where slug = $1 and status = 'active'`,
    [slug],
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const shop = await getShop((await params).slug);
  return { title: shop ? shop.name : "Shop not found" };
}

async function trackAction(fd: FormData) {
  "use server";
  const code = String(fd.get("code") ?? "")
    .trim()
    .toLowerCase()
    .replace(/^.*\/track\//, "");
  if (/^[a-z0-9]{8,32}$/.test(code)) redirect(`/track/${code}`);
  const slug = String(fd.get("slug") ?? "");
  redirect(/^[a-z0-9-]{3,48}$/.test(slug) ? `/shop/${slug}?invalid=1` : "/");
}

export default async function ShopPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ invalid?: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) notFound();
  const invalid = Boolean((await searchParams).invalid);

  return (
    <div className="min-h-screen bg-bg">
      <header className="flex items-center justify-end px-5 py-4">
        <ThemeToggle />
      </header>
      <main className="mx-auto max-w-lg px-5 pb-16">
        <div className="flex flex-col items-center text-center">
          {shop.logo_data ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shop.logo_data} alt="" className="h-20 w-20 rounded-2xl border border-border bg-white object-contain" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-border bg-card text-2xl font-semibold text-gold">
              {shop.name.slice(0, 1)}
            </div>
          )}
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-fg">{shop.name}</h1>
          {shop.category ? <p className="mt-1 text-sm text-muted">{shop.category}</p> : null}
        </div>

        <form action={trackAction} className="card mt-8 p-5">
          <input type="hidden" name="slug" value={shop.slug} />
          <label htmlFor="code" className="label">
            Track your repair
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input id="code" name="code" placeholder="Paste your tracking link or code" className="field pl-9" autoComplete="off" />
            </div>
            <button type="submit" className="h-[38px] rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:bg-accent/90">
              Track
            </button>
          </div>
          <p className={invalid ? "mt-2 text-xs text-danger" : "mt-2 text-xs text-muted"}>
            {invalid ? "That code doesn't look right. Check your ticket or the link the shop sent you." : "The code is printed under the QR code on your repair ticket."}
          </p>
        </form>

        <div className="card mt-4 p-5">
          <ul className="space-y-3 text-sm">
            {shop.contact_number ? (
              <li>
                <a href={`tel:${shop.contact_number.replace(/[^0-9+]/g, "")}`} className="flex items-center gap-3 text-fg hover:underline">
                  <Phone className="h-4 w-4 text-muted" /> {shop.contact_number}
                </a>
              </li>
            ) : null}
            {shop.email ? (
              <li>
                <a href={`mailto:${shop.email}`} className="flex items-center gap-3 text-fg hover:underline">
                  <Mail className="h-4 w-4 text-muted" /> {shop.email}
                </a>
              </li>
            ) : null}
            {shop.address ? (
              <li className="flex items-start gap-3 text-fg">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" /> {shop.address}
              </li>
            ) : null}
            {shop.operating_hours ? (
              <li className="flex items-center gap-3 text-muted">
                <Clock className="h-4 w-4" /> {shop.operating_hours}
              </li>
            ) : null}
          </ul>
        </div>
        <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-muted">
          <LogoMark className="h-4 w-4" /> Powered by FixTrack
        </p>
      </main>
    </div>
  );
}
