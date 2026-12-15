import { NextResponse, type NextRequest } from "next/server";
import { sessionCookieOptions, validCredentials } from "@/lib/auth";
import { validateProductionConfig } from "@/lib/config";
import { loginDestination, type loginErrors } from "@/lib/login";
import {
  clearLoginAttempts,
  loginRateLimitKey,
  loginRetryAfter,
  recordFailedLogin,
} from "@/lib/rate-limit";
import { SESSION_COOKIE, signSessionToken, verifySessionToken } from "@/lib/session";

function clientIp(headers: Headers) {
  return (
    headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    headers.get("x-real-ip") ||
    headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return new NextResponse(null, { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  const next = loginDestination(form?.get("next"));
  const asJson = request.headers.get("accept")?.includes("application/json");

  function respond(status: number, error?: keyof typeof loginErrors, retryAfter?: number) {
    const headers = new Headers({ "Cache-Control": "private, no-store" });
    if (retryAfter) headers.set("Retry-After", String(retryAfter));

    // The browser must send the cookie back before the proxy grants access.
    // Relative locations also keep the public host and port behind a reverse proxy.
    const params = new URLSearchParams({ next });
    if (error) params.set("error", error);
    else params.set("check", "1");
    const location = `/login?${params}`;

    if (asJson) {
      return NextResponse.json(error ? { error } : { location }, { status, headers });
    }
    headers.set("Location", location);
    return new NextResponse(null, { status: 303, headers });
  }

  const name = form?.get("username");
  const username = typeof name === "string" ? name.trim() : "";
  const password = form?.get("password");
  if (!username || typeof password !== "string" || !password) {
    return respond(400, "invalid");
  }

  try {
    validateProductionConfig();
    if (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) {
      return respond(200);
    }

    const key = loginRateLimitKey(clientIp(request.headers), username);
    const retryAfter = loginRetryAfter(key);
    if (retryAfter) return respond(429, "limited", retryAfter);

    if (!(await validCredentials(username, password))) {
      recordFailedLogin(key);
      return respond(401, "invalid");
    }

    const token = await signSessionToken();
    const response = respond(200);
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    clearLoginAttempts(key);
    return response;
  } catch (error) {
    console.error("Login unavailable", error);
    return respond(503, "unavailable");
  }
}
