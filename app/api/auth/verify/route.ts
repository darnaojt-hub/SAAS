import { NextResponse, type NextRequest } from "next/server";
import { consumeAuthToken } from "@/lib/auth-tokens";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/url";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (req.headers.get("next-router-prefetch") || req.headers.get("rsc")) return new NextResponse(null, { status: 204 });
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const userId = await consumeAuthToken(token, "verify_email");
  if (!userId) return NextResponse.redirect(await absoluteUrl("/verify-email?invalid=1"), 303);
  await db.q(`update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1`, [userId]);
  return NextResponse.redirect(await absoluteUrl("/onboarding"), 303);
}
