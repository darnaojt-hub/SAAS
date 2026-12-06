import { NextResponse, type NextRequest } from "next/server";

// Fast cookie-presence gate. Real session validation happens server-side in every page and action.
export function middleware(req: NextRequest) {
  if (!req.cookies.has("ft_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/onboarding", "/print/:path*", "/suspended", "/admin-setup"],
};
