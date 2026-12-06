import { AppError } from "@/lib/action";

const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Validates a logo data URL from the LogoInput component (or empty = no logo). */
export function validLogo(v: string | undefined): string | null {
  if (!v) return null;
  if (v.length > 350_000 || !LOGO_RE.test(v)) throw new AppError("Logo must be a PNG, JPG or WebP image under 250 KB.", "logo_data");
  return v;
}

export const DEMO_EMAIL_DOMAIN = "@demo.fixtrack.invalid";
