import { NextResponse, type NextRequest } from "next/server";
import { loginDestination } from "@/lib/login";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  // POST handlers and Server Actions perform their own authorization.
  // Never replay their request bodies through a navigation redirect.
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);
  let destination: URL;
  if (pathname === "/login") {
    if (!session) return NextResponse.next();
    destination = new URL(loginDestination(searchParams.get("next")), request.url);
  } else {
    if (session) return NextResponse.next();
    destination = new URL("/login", request.url);
    destination.searchParams.set("next", loginDestination(pathname + search));
    if (token) destination.searchParams.set("error", "expired");
  }

  return NextResponse.redirect(destination, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
