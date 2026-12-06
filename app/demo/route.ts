import { NextResponse, type NextRequest } from "next/server";
import { clientIp, createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { absoluteUrl } from "@/lib/url";

export const dynamic = "force-dynamic";

/** Signs the visitor into the isolated, sample-data demo workspace. */
export async function GET(req: NextRequest) {
  // Never start a session from a router prefetch or RSC fetch — only from a real navigation.
  if (req.headers.get("next-router-prefetch") || req.headers.get("rsc")) {
    return new NextResponse(null, { status: 204 });
  }
  const ip = (await clientIp()) ?? "unknown";
  if (!rateLimit(`demo:${ip}`, 30, 60 * 60_000)) return NextResponse.redirect(await absoluteUrl("/"));
  const owner = await db.one<{ id: string }>(
    `select u.id from businesses b join users u on u.id = b.owner_id where b.is_demo and b.slug = 'demo' and u.is_active`,
  );
  if (!owner) return NextResponse.redirect(await absoluteUrl("/"));
  await createSession(owner.id);
  return NextResponse.redirect(await absoluteUrl("/dashboard"), 303);
}
