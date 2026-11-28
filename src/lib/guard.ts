import crypto from "node:crypto";
import { NextResponse } from "next/server";

const buckets = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}

/**
 * Server-side maintenance mode gate.
 * Blocks all state-changing requests with 503 when MAINTENANCE_MODE=true,
 * unless a valid x-smoke-test-secret header matches SMOKE_TEST_SECRET.
 */
export function checkMaintenance(req: Request): NextResponse | null {
  if (process.env.MAINTENANCE_MODE !== "true") return null;
  const expected = process.env.SMOKE_TEST_SECRET;
  const provided = req.headers.get("x-smoke-test-secret");
  if (expected && provided && expected.length === provided.length) {
    try {
      if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided))) {
        return null;
      }
    } catch {}
  }
  return NextResponse.json(
    { error: "Maintenance in progress. Online play is temporarily paused." },
    { status: 503 }
  );
}

/**
 * Basic per-IP sliding-window rate limiter for API routes.
 * Returns 429 Too Many Requests if the limit is exceeded.
 */
export function checkRateLimit(req: Request, scope: string, maxRequests = 60, windowMs = 60_000): NextResponse | null {
  const now = Date.now();
  if (buckets.size > 2000) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }
  const key = `${scope}:${getClientIp(req)}`;
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  entry.count++;
  if (entry.count > maxRequests) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }
  return null;
}
