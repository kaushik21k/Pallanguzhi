import { NextResponse } from "next/server";
import { z } from "zod";
export const playerSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} _.-]+$/u) });
export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const json: unknown = await req.json(); return schema.parse(json);
}
export function fail(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return NextResponse.json({ error: message }, { status });
}
export const json = (value: unknown, status = 200) => NextResponse.json(value, { status });
