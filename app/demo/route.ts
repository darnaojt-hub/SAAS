import { NextResponse, type NextRequest } from "next/server";
import { clientIp, createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Signs the visitor into the isolated, sample-data demo workspace. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.search = "";
  const ip = (await clientIp()) ?? "unknown";
  if (!rateLimit(`demo:${ip}`, 30, 60 * 60_000)) {
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  const owner = await db.one<{ id: string }>(
    `select u.id from businesses b join users u on u.id = b.owner_id where b.is_demo and b.slug = 'demo' and u.is_active`,
  );
  if (!owner) {
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  await createSession(owner.id);
  url.pathname = "/dashboard";
  return NextResponse.redirect(url);
}
