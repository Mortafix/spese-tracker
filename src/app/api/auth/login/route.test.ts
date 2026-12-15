import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginDestination } from "@/lib/login";
import { clearLoginAttempts, loginRateLimitKey } from "@/lib/rate-limit";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  verifySessionToken,
} from "@/lib/session";
import { proxy } from "@/proxy";
import { POST } from "./route";

const host = "http://localhost:3000";
const next = "/expenses?view=mine&details=1";
const password = " test pass ";
const hash = bcrypt.hashSync(password, 4);
const ip = "192.0.2.1";

function request(fields: Record<string, string> = {}, headers: Record<string, string> = {}) {
  return new NextRequest(host + "/api/auth/login", {
    method: "POST",
    headers: {
      "x-forwarded-for": ip,
      "x-forwarded-host": "spese.example",
      "x-forwarded-proto": "https",
      accept: "application/json",
      ...headers,
    },
    body: new URLSearchParams({ username: " demo ", password, next, ...fields }),
  });
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("APP_USERNAME", "demo");
  vi.stubEnv("APP_PASSWORD_HASH", hash);
  vi.stubEnv("SESSION_SECRET", "test-session-secret-only-for-vitest");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
});

afterEach(() => {
  clearLoginAttempts(loginRateLimitKey(ip, "demo"));
  clearLoginAttempts(loginRateLimitKey(ip, "unknown"));
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("login", () => {
  it("accepts the portable hash produced by the setup script", async () => {
    vi.stubEnv("APP_PASSWORD_HASH", `base64:${Buffer.from(hash).toString("base64")}`);
    const result = await POST(request());
    expect(result.cookies.get(SESSION_COOKIE)).toBeDefined();
  });

  it("preserves filters through the cookie round trip, without exposing the internal host", async () => {
    const gate = await proxy(new NextRequest(host + next + "&_rsc=internal"));
    const login = new URL(gate.headers.get("location")!);
    expect(login.pathname).toBe("/login");
    expect(login.searchParams.get("next")).toBe(next);

    const result = await POST(request());
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toContain("no-store");
    const { location } = await result.json();
    expect(location).toMatch(/^\/login\?/);
    const cookie = result.cookies.get(SESSION_COOKIE)!;
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    expect(await verifySessionToken(cookie.value)).toEqual({ username: "demo" });

    const withoutCookie = await proxy(new NextRequest(host + location));
    expect(withoutCookie.headers.has("location")).toBe(false);
    const withCookie = new NextRequest(host + location);
    withCookie.cookies.set(SESSION_COOKIE, cookie.value);
    expect((await proxy(withCookie)).headers.get("location")).toBe(host + next);
  });

  it("uses a relative 303 for native forms, including a stale form in another tab", async () => {
    vi.stubEnv("APP_PASSWORD_HASH", hash.replaceAll("$", "\\$"));
    const form = () => request({}, { accept: "text/html" });
    const first = await POST(form());
    expect(first.status).toBe(303);
    expect(first.headers.get("location")).toMatch(/^\/login\?/);
    const stale = form();
    stale.cookies.set(SESSION_COOKIE, first.cookies.get(SESSION_COOKIE)!.value);
    expect((await proxy(stale)).headers.has("location")).toBe(false);
    const second = await POST(stale);
    expect(second.status).toBe(303);
    expect(second.headers.get("location")).toBe(first.headers.get("location"));
    expect(second.headers.has("set-cookie")).toBe(false);
  });

  it.each([
    "/login",
    "//example.org",
    "/\\example.org",
    "https://example.org",
    "/api/auth/login",
    "/../login",
    null,
  ])("falls back to the dashboard for %s", (value) => {
    expect(loginDestination(value)).toBe("/dashboard");
  });

  it("rejects incomplete, incorrect and cross-site submissions without a cookie", async () => {
    for (const [req, status] of [
      [request({ username: "" }), 400],
      [request({ password: password.trim() }), 401],
      [request({ username: "unknown" }), 401],
      [request({}, { "sec-fetch-site": "cross-site" }), 403],
    ] as const) {
      const result = await POST(req);
      expect(result.status).toBe(status);
      expect(result.headers.has("set-cookie")).toBe(false);
    }
  });

  it("limits failed attempts, reports the delay and allows retry after expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const fail = () => POST(request({ password: "wrong" }));
    await fail();
    expect((await POST(request())).status).toBe(200);
    for (let i = 0; i < 5; i++) expect((await fail()).status).toBe(401);
    const blocked = await POST(request());
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("900");
    expect(blocked.headers.has("set-cookie")).toBe(false);
    vi.setSystemTime(Date.now() + 900_000);
    expect((await POST(request())).status).toBe(200);
  });

  it("rejects invalid, expired or no longer configured sessions", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const token = (await POST(request())).cookies.get(SESSION_COOKIE)!.value;
    expect(await verifySessionToken("invalid")).toBeNull();
    vi.stubEnv("APP_USERNAME", "changed");
    expect(await verifySessionToken(token)).toBeNull();
    vi.stubEnv("APP_USERNAME", "demo");
    vi.setSystemTime(Date.now() + SESSION_MAX_AGE * 1000);
    expect(await verifySessionToken(token)).toBeNull();
    const expired = new NextRequest(host + next);
    expired.cookies.set(SESSION_COOKIE, token);
    const login = new URL((await proxy(expired)).headers.get("location")!);
    expect(login.searchParams.get("error")).toBe("expired");
  });

  it.each(["", "bad-hash", "base64:"])("rejects demo access in production with hash '%s'", async (value) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("APP_PASSWORD_HASH", value);
    const result = await POST(request({ password: "password" }));
    expect(result.status).toBe(503);
    expect(result.headers.has("set-cookie")).toBe(false);
    expect(await result.json()).toEqual({ error: "unavailable" });
  });
});
