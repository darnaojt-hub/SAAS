import {
  ArrowRight,
  BellRing,
  ClipboardList,
  FileText,
  HardHat,
  LineChart,
  Mail,
  MessageSquareOff,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { LandingPreview } from "@/components/landing-preview";
import { Logo } from "@/components/logo";
import { PricingTable } from "@/components/pricing";
import { LinkButton } from "@/components/ui";
import { ThemeToggle } from "@/components/client";
import { PLAN_FEATURE_ROWS, getPlans, getSystemSettings } from "@/lib/plans";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: Smartphone,
    title: "Customer tracking portal",
    body: "Every repair gets a private link and QR code. Customers see status, timeline, balance and warranty — without calling the shop.",
    highlight: true,
  },
  {
    icon: ClipboardList,
    title: "Digital repair tickets",
    body: "Capture device, IMEI or serial, issue, condition, accessories and estimates in one form. Ticket numbers are generated automatically.",
  },
  {
    icon: QrCode,
    title: "QR tickets & receipts",
    body: "Print claim stubs on A4 or 58mm/80mm thermal printers, or save them as PDF, with a QR code that opens the tracking page.",
  },
  {
    icon: Wallet,
    title: "Payments & balances",
    body: "Record deposits and partial payments by cash, GCash, Maya or bank transfer. Remaining balances update on their own.",
  },
  {
    icon: HardHat,
    title: "Technicians & team",
    body: "Assign jobs, let technicians post progress updates and diagnosis notes, and see who is carrying what workload.",
  },
  {
    icon: LineChart,
    title: "Live dashboard & reports",
    body: "Pending, in-progress and unclaimed devices, revenue, overdue repairs and outstanding balances — all from your real records.",
  },
  {
    icon: BellRing,
    title: "Approvals in one tap",
    body: "Send a repair estimate to the customer's tracking page. They approve or decline online and you get notified instantly.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    body: "Each shop's records are isolated at the database level. Tracking pages never show IMEI, internal notes or contact details.",
  },
];

const STEPS = [
  { n: "01", title: "Set up your shop", body: "Register, add your logo, address and operating hours. Your workspace is ready in minutes." },
  { n: "02", title: "Log the repair", body: "Create a ticket at the counter, take the deposit, and print a claim stub with a QR code." },
  { n: "03", title: "Customers track it", body: "They scan the QR code to see progress, approve estimates and check their balance." },
  { n: "04", title: "Release and get paid", body: "Mark it ready, collect the balance, release the device — warranty dates are tracked for you." },
];

const BENEFITS = [
  { icon: MessageSquareOff, title: "Fewer “Tapos na po ba?” messages", body: "Status updates live on the tracking page, so your phone stops interrupting the bench." },
  { icon: FileText, title: "No more lost paper tickets", body: "Every device, deposit and promise date is searchable — by name, phone, ticket or IMEI." },
  { icon: Wallet, title: "Know who still owes you", body: "Outstanding balances and unclaimed devices are always one click away." },
  { icon: ShieldCheck, title: "Look like a bigger shop", body: "Branded receipts and a professional tracking page build trust with every customer." },
];

const FAQ = [
  {
    q: "Do my customers need to create an account?",
    a: "No. Each repair has a secure tracking link and QR code. Anyone with the link can see that one repair's status — nothing else.",
  },
  {
    q: "Is there a free trial?",
    a: "Yes. Every new shop gets 14 days with Professional features. No credit card is required to start.",
  },
  {
    q: "How do I pay for a subscription?",
    a: "Pay through GCash and submit the reference number in your dashboard. Your plan is activated once the payment is verified by our team.",
  },
  {
    q: "What happens if my subscription expires?",
    a: "Your records stay safe and viewable. Creating new repair orders and customers is paused until you renew.",
  },
  {
    q: "Can I print on a thermal printer?",
    a: "Yes. Tickets come in A4, 58mm and 80mm layouts. You can also save any ticket as a PDF from the print dialog.",
  },
  {
    q: "Do you store device passwords or PINs?",
    a: "No. FixTrack deliberately has no field for device passcodes. Ask the customer to unlock the device in person when needed.",
  },
  {
    q: "Is my data private?",
    a: "Each shop's data is isolated with database row-level security. We follow privacy-by-design principles in line with the Philippine Data Privacy Act of 2012.",
  },
];

export default async function LandingPage() {
  const [plans, settings] = await Promise.all([getPlans(), getSystemSettings()]);
  const supportEmail = settings.support_email || process.env.CONTACT_EMAIL || "";

  return (
    <div className="bg-bg">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
          <Logo />
          <nav className="hidden items-center gap-6 text-[13.5px] text-muted md:flex">
            <a href="#features" className="hover:text-fg">Features</a>
            <a href="#how" className="hover:text-fg">How it works</a>
            <a href="#pricing" className="hover:text-fg">Pricing</a>
            <a href="#faq" className="hover:text-fg">FAQ</a>
            <a href="#contact" className="hover:text-fg">Contact</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LinkButton href="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">
              Log in
            </LinkButton>
            <LinkButton href="/register" size="sm">
              Start Free Trial
            </LinkButton>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_50%_at_50%_0%,rgb(var(--accent)/0.10),transparent)]" />
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-16 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/5 px-3 py-1 text-[12px] font-medium text-gold">
              Repair Smarter. Track Better.
            </p>
            <h1 className="text-balance text-4xl font-semibold tracking-tight text-fg sm:text-6xl">
              Manage Every Repair. Grow Your Business.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-balance text-base text-muted sm:text-lg">
              Simplify repair management, keep customers informed, and grow your repair business with one powerful platform.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <LinkButton href="/register" size="lg" className="w-full sm:w-auto">
                Start Free Trial <ArrowRight />
              </LinkButton>
              <LinkButton href="/demo" variant="outline" size="lg" className="w-full sm:w-auto">
                View Live Demo
              </LinkButton>
            </div>
            <p className="mt-4 text-xs text-muted">14-day free trial · No credit card required · Built for shops in the Philippines</p>
          </div>
          <div className="mx-auto mt-14 max-w-5xl">
            <LandingPreview />
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-border bg-bg2/40 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <p className="text-[13px] font-medium text-accent">Features</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-fg">Everything the counter and the bench need</h2>
            <p className="mt-3 text-muted">Replace handwritten tickets, spreadsheets and endless follow-up messages with one system your whole team uses.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className={f.highlight ? "card border-gold/40 p-5 sm:col-span-2 lg:col-span-2" : "card p-5"}>
                <f.icon className={f.highlight ? "h-5 w-5 text-gold" : "h-5 w-5 text-accent"} />
                <p className="mt-4 text-sm font-semibold text-fg">{f.title}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <p className="text-[13px] font-medium text-accent">How it works</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-fg">From drop-off to pickup in four steps</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="relative rounded-xl border border-border p-5">
                <p className="font-mono text-xs text-gold">{s.n}</p>
                <p className="mt-3 text-sm font-semibold text-fg">{s.title}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="border-y border-border bg-bg2/40 py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-[13px] font-medium text-accent">Why shops switch</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-fg">Spend less time answering, more time repairing</h2>
            <p className="mt-3 text-muted">
              FixTrack is designed around how Filipino repair shops actually work — walk-in customers, deposits, GCash payments and
              devices waiting to be claimed.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <div key={b.title} className="card p-5">
                <b.icon className="h-5 w-5 text-accent" />
                <p className="mt-3 text-sm font-semibold text-fg">{b.title}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{b.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-[13px] font-medium text-accent">Pricing</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-fg">Simple plans that grow with your shop</h2>
          </div>
          <PricingTable plans={plans} rows={PLAN_FEATURE_ROWS} ctaHref="/register" />
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-border bg-bg2/40 py-20">
        <div className="mx-auto max-w-3xl px-5">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-fg">Frequently asked questions</h2>
          <div className="mt-10 divide-y divide-border rounded-xl border border-border bg-card">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-fg">
                  {f.q}
                  <span className="text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="card flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-fg">Questions before you start?</h2>
              <p className="mt-2 text-sm text-muted">
                {supportEmail
                  ? "Send us a message and we'll help you set up your shop."
                  : "Already using FixTrack? Open Help & Support in your dashboard to reach our team."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {supportEmail ? (
                <a href={`mailto:${supportEmail}`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-5 text-sm font-medium text-fg hover:bg-bg2">
                  <Mail className="h-4 w-4" /> {supportEmail}
                </a>
              ) : null}
              <LinkButton href="/register" size="lg">
                Start Free Trial
              </LinkButton>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-[13px] text-muted md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <span>Repair Smarter. Track Better.</span>
          </div>
          <nav className="flex flex-wrap gap-5">
            <Link href="/terms" className="hover:text-fg">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-fg">Privacy Policy</Link>
            <Link href="/login" className="hover:text-fg">Log in</Link>
            <Link href="/register" className="hover:text-fg">Register</Link>
          </nav>
          <p>© {new Date().getFullYear()} FixTrack</p>
        </div>
      </footer>
    </div>
  );
}
