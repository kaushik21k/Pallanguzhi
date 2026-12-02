import { NextResponse } from "next/server";
import { z } from "zod";
export const playerSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} _.-]+$/u) });
export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const json: unknown = await req.json(); return schema.parse(json);
}
export function fail(error: unknown, status = 500) {
  if (error instanceof z.ZodError || error instanceof SyntaxError) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const errorType = error instanceof Error ? error.name : typeof error;
  const rawCode = typeof error === "object" && error !== null && "code" in error
    ? (error as { code?: unknown }).code
    : undefined;
  const safeCode = typeof rawCode === "string" && /^[A-Z0-9_-]{2,12}$/.test(rawCode) ? rawCode : undefined;
  console.error(JSON.stringify({ event: "api_request_failed", errorType, ...(safeCode ? { errorCode: safeCode } : {}) }));

  return NextResponse.json({ error: "Service temporarily unavailable." }, { status });
}
export const json = (value: unknown, status = 200) => NextResponse.json(value, { status });
