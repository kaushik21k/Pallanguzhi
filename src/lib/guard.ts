import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { serviceDb } from "@/lib/supabase/admin";

function getTrustedClientIp(req: Request): string {
  const vercel = req.headers.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0].trim();
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "local";
}

function hashRateLimitKey(scope: string, ip: string): string {
  const secret = process.env.RATE_LIMIT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "local-dev-secret";
  return crypto.createHmac("sha256", secret).update(`${scope}:${ip}`).digest("hex");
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
 * Shared, atomic Supabase-backed rate limiter (keyed HMAC-SHA256 hash, no raw IP stored).
 * Returns 429 Too Many Requests if the limit is exceeded.
 */
export async function checkRateLimit(
  req: Request,
  scope: string,
  maxRequests = 60,
  windowMs = 60_000
): Promise<NextResponse | null> {
  try {
    const keyHash = hashRateLimitKey(scope, getTrustedClientIp(req));
    const { data: allowed, error } = await serviceDb().rpc("check_rate_limit", {
      p_key_hash: keyHash,
      p_max: maxRequests,
      p_window_ms: windowMs,
    });
    if (error || allowed === null || allowed === undefined) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 });
    }
    if (allowed === false) {
      return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
    }
    return null;
  } catch {
    return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 });
  }
}
