import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PrintButton } from "@/components/client";
import { tenantTx } from "@/lib/db";
import { fmtDate, fmtDateTime, peso } from "@/lib/format";
import { DUE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { requireTenant } from "@/lib/tenant";
import { trackingUrl } from "@/lib/url";
import { cn, str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Print repair ticket" };
export const dynamic = "force-dynamic";

type Data = {
  ticket_number: string;
  tracking_token: string;
  device_category: string;
  device_brand: string;
  device_model: string;
  serial_imei: string | null;
  reported_issue: string;
  physical_condition: string | null;
  accessories: string | null;
  estimated_cost: number | null;
  final_cost: number | null;
  estimated_completion: string | null;
  received_at: Date;
  warranty_days: number;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  due: number;
  paid: number;
  deposits: number;
  name: string;
  address: string | null;
  contact_number: string | null;
  email: string | null;
  operating_hours: string | null;
  logo_data: string | null;
  receipt_footer: string | null;
  repair_terms: string | null;
};

export default async function PrintRepairPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sizeParam = str((await searchParams).size);
  const size: "a4" | "80" | "58" = sizeParam === "58" ? "58" : sizeParam === "80" ? "80" : "a4";
  const ctx = await requireTenant();

  const o = await tenantTx(ctx.businessId, (d) =>
    d.one<Data & { technician_id: string | null }>(
      `select r.ticket_number, r.tracking_token, r.device_category, r.device_brand, r.device_model, r.serial_imei, r.reported_issue,
              r.physical_condition, r.accessories, r.estimated_cost::float8, r.final_cost::float8, r.estimated_completion, r.received_at,
              r.warranty_days, r.technician_id,
              c.full_name as customer_name, c.phone as customer_phone, c.email as customer_email,
              ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid,
              (select coalesce(sum(amount), 0)::float8 from payments where repair_order_id = r.id and kind = 'deposit') as deposits,
              b.name, b.address, b.contact_number, b.email, b.operating_hours, b.logo_data, s.receipt_footer, s.repair_terms
         from repair_orders r
         join customers c on c.id = r.customer_id
         join businesses b on b.id = r.business_id
         join business_settings s on s.business_id = r.business_id
         ${PAID_LATERAL}
        where r.id = $1 and r.business_id = $2`,
      [id, ctx.businessId],
    ),
  );
  if (!o) notFound();
  if (ctx.role === "technician" && o.technician_id !== ctx.user.id) notFound();

  const url = await trackingUrl(o.tracking_token);
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 300, color: { dark: "#000000", light: "#FFFFFF" } });
  const thermal = size !== "a4";
  const width = size === "58" ? "58mm" : size === "80" ? "80mm" : "210mm";
  const balance = Math.max(o.due - o.paid, 0);
  const pageCss =
    size === "a4"
      ? "@page { size: A4; margin: 14mm; }"
      : `@page { size: ${width} auto; margin: 2mm; } body { width: ${width}; }`;

  const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
    <div className={cn("flex justify-between gap-3", strong && "font-bold")}>
      <span>{k}</span>
      <span className="text-right">{v}</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-200 py-6 print:bg-white print:py-0">
      <style>{`${pageCss} @media print { html, body { background: #fff !important; } }`}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3 px-4 text-sm text-neutral-700">
        <div className="flex gap-1">
          {(["a4", "80", "58"] as const).map((s) => (
            <a key={s} href={`?size=${s}`} className={cn("rounded-md px-3 py-1.5", size === s ? "bg-neutral-900 text-white" : "bg-white hover:bg-neutral-100")}>
              {s === "a4" ? "A4" : `${s}mm`}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs sm:inline">Tip: choose “Save as PDF” in the print dialog to download.</span>
          <PrintButton />
        </div>
      </div>

      <div
        className={cn("mx-auto bg-white text-black shadow-lg print:shadow-none", thermal ? "p-2 font-mono text-[10.5px] leading-snug" : "p-10 text-[12.5px]")}
        style={{ width, maxWidth: "100%" }}
      >
        {/* Header */}
        <div className={cn(thermal ? "text-center" : "flex items-start justify-between gap-6 border-b border-neutral-300 pb-5")}>
          <div className={cn(thermal ? "flex flex-col items-center" : "flex items-start gap-4")}>
            {o.logo_data ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.logo_data} alt="" className={cn("object-contain", thermal ? "mb-1 h-10 w-10 grayscale" : "h-14 w-14")} />
            ) : null}
            <div>
              <p className={cn("font-bold", thermal ? "text-[12px]" : "text-lg")}>{o.name}</p>
              {o.address ? <p>{o.address}</p> : null}
              <p>{[o.contact_number, o.email].filter(Boolean).join(" · ")}</p>
              {o.operating_hours ? <p>{o.operating_hours}</p> : null}
            </div>
          </div>
          {!thermal ? (
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-neutral-500">Repair ticket</p>
              <p className="font-mono text-xl font-bold">{o.ticket_number}</p>
              <p className="text-neutral-600">Received {fmtDateTime(o.received_at)}</p>
            </div>
          ) : (
            <div className="my-2 border-y border-dashed border-black py-1">
              <p className="font-bold">REPAIR TICKET {o.ticket_number}</p>
              <p>{fmtDateTime(o.received_at)}</p>
            </div>
          )}
        </div>

        <div className={cn(thermal ? "space-y-2" : "mt-6 grid grid-cols-2 gap-8")}>
          <section>
            <p className={cn("font-bold", !thermal && "mb-2 text-[11px] uppercase tracking-wider text-neutral-500")}>Customer</p>
            <p>{o.customer_name}</p>
            {o.customer_phone ? <p>{o.customer_phone}</p> : null}
            {o.customer_email && !thermal ? <p>{o.customer_email}</p> : null}
          </section>
          <section>
            <p className={cn("font-bold", !thermal && "mb-2 text-[11px] uppercase tracking-wider text-neutral-500")}>Device</p>
            <p>
              {o.device_brand} {o.device_model} ({o.device_category})
            </p>
            {o.serial_imei ? <p>S/N / IMEI: {o.serial_imei}</p> : null}
            {o.physical_condition ? <p>Condition: {o.physical_condition}</p> : null}
            {o.accessories ? <p>Accessories: {o.accessories}</p> : null}
          </section>
        </div>

        <section className={cn(thermal ? "mt-2" : "mt-6")}>
          <p className={cn("font-bold", !thermal && "mb-2 text-[11px] uppercase tracking-wider text-neutral-500")}>Reported issue</p>
          <p className="whitespace-pre-wrap">{o.reported_issue}</p>
          {o.estimated_completion ? <p className="mt-1">Estimated completion: {fmtDate(o.estimated_completion)}</p> : null}
          {o.warranty_days > 0 ? <p>Warranty: {o.warranty_days} days from release</p> : null}
        </section>

        <div className={cn(thermal ? "mt-2 border-t border-dashed border-black pt-2" : "mt-6 flex items-end justify-between gap-8 border-t border-neutral-300 pt-5")}>
          <div className={cn(thermal ? "space-y-0.5" : "w-72 space-y-1")}>
            <Row k="Estimated cost" v={o.estimated_cost !== null ? peso(o.estimated_cost) : "To be advised"} />
            {o.final_cost !== null ? <Row k="Final cost" v={peso(o.final_cost)} /> : null}
            <Row k="Deposit" v={peso(o.deposits)} />
            {o.paid - o.deposits > 0 ? <Row k="Other payments" v={peso(o.paid - o.deposits)} /> : null}
            <Row k="Remaining balance" v={peso(balance)} strong />
          </div>
          <div className={cn("flex flex-col items-center", thermal && "mt-3")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="Tracking QR code" className={thermal ? "h-28 w-28" : "h-32 w-32"} />
            <p className={cn("text-center", thermal ? "text-[9px]" : "text-[11px] text-neutral-600")}>Scan to track your repair</p>
          </div>
        </div>

        {o.repair_terms ? (
          <section className={cn(thermal ? "mt-2 border-t border-dashed border-black pt-2 text-[9.5px]" : "mt-6 text-[11px] text-neutral-700")}>
            <p className="font-bold">Terms and conditions</p>
            <p className="whitespace-pre-wrap">{o.repair_terms}</p>
          </section>
        ) : null}

        <div className={cn(thermal ? "mt-5 space-y-5" : "mt-12 grid grid-cols-2 gap-12")}>
          <div>
            <div className="border-b border-black" style={{ height: thermal ? 24 : 36 }} />
            <p className="mt-1 text-center">Customer signature over printed name</p>
          </div>
          <div>
            <div className="border-b border-black" style={{ height: thermal ? 24 : 36 }} />
            <p className="mt-1 text-center">Received by / Date</p>
          </div>
        </div>

        {o.receipt_footer ? <p className={cn("text-center", thermal ? "mt-3" : "mt-10 text-neutral-600")}>{o.receipt_footer}</p> : null}
        <p className={cn("text-center text-neutral-500", thermal ? "mt-2 text-[8.5px]" : "mt-4 text-[10px]")}>Track online: {url}</p>
      </div>
    </div>
  );
}
