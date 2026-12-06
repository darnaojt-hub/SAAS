import { NextResponse, type NextRequest } from "next/server";
import { consumeAuthToken } from "@/lib/auth-tokens";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const userId = await consumeAuthToken(token, "verify_email");
  const url = req.nextUrl.clone();
  url.search = "";
  if (!userId) {
    url.pathname = "/verify-email";
    url.searchParams.set("invalid", "1");
    return NextResponse.redirect(url);
  }
  await db.q(`update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1`, [userId]);
  url.pathname = "/onboarding";
  return NextResponse.redirect(url);
}
