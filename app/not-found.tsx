import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-6 text-center">
      <Logo />
      <p className="mt-6 font-mono text-sm text-gold">404</p>
      <h1 className="text-2xl font-semibold tracking-tight text-fg">Page not found</h1>
      <p className="max-w-sm text-sm text-muted">The page you&apos;re looking for doesn&apos;t exist or the link has expired.</p>
      <Link href="/" className="mt-2 text-sm font-medium text-accent hover:underline">
        Go to homepage
      </Link>
    </div>
  );
}
