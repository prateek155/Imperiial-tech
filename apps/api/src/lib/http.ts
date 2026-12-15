import type { Context } from "hono";
import { z } from "zod";
import type { ApiEnv } from "../env";

export const uuidSchema = z.string().uuid();
export const slugSchema = z.string().trim().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and hyphens.");
export const nullableUuid = uuidSchema.nullable().optional();
export const hexColorSchema = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #397BFF.");
export const httpsUrlSchema = z.string().trim().url().max(1000).refine((value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}, "URLs must use HTTPS without embedded credentials.");

export function jsonError(
  context: Context<ApiEnv>,
  code: string,
  message: string,
  status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503 = 400,
) {
  return context.json({ success: false as const, error: { code, message } }, status);
}

export async function parseJsonBody<T>(
  context: Context<ApiEnv>,
  schema: z.ZodType<T>,
): Promise<{ data: T } | { response: Response }> {
  let input: unknown;
  try {
    input = await context.req.json();
  } catch {
    return { response: jsonError(context, "INVALID_JSON", "Provide a valid JSON request body.") };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      response: jsonError(
        context,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "The submitted data is invalid.",
      ),
    };
  }
  return { data: parsed.data };
}

export function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 160);
}

export function parseAllowedOrigins(raw: string | undefined, fallback = "http://localhost:3000"): string[] {
  const candidates = (raw ?? "")
    .split(",")
    .map((item) => item.trim().replace(/\/$/, ""))
    .filter(Boolean);
  if (candidates.length > 0) return candidates;
  return [fallback.replace(/\/$/, "")];
}

export function matchAllowedOrigin(
  origin: string | undefined,
  allowedRaw: string | undefined,
  fallback = "http://localhost:3000",
): string {
  if (!origin) return "";
  const normalized = origin.trim().replace(/\/$/, "");
  const allowed = parseAllowedOrigins(allowedRaw, fallback);
  return allowed.includes(normalized) ? origin : "";
}

export function isRequestOriginAllowed(
  context: Context<ApiEnv>,
  allowedRaw: string | undefined,
  fallback = "http://localhost:3000",
): boolean {
  const origin = context.req.header("origin");
  return Boolean(matchAllowedOrigin(origin, allowedRaw, fallback));
}

export function isHttpsRequest(context: Context<ApiEnv>): boolean {
  const forwardedProto = context.req.header("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto === "https") return true;
  if (forwardedProto === "http") return false;
  try {
    return new URL(context.req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function sessionCookieOptions(context: Context<ApiEnv>, maxAgeSeconds: number) {
  const secure = isHttpsRequest(context);
  let crossSite = context.env?.CROSS_SITE_COOKIES === "true";

  if (!crossSite && secure) {
    const originHeader = context.req.header("origin");
    const requestHost =
      context.req.header("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase() ??
      context.req.header("host")?.trim().toLowerCase() ??
      new URL(context.req.url).host.toLowerCase();
    if (originHeader) {
      try {
        const originHost = new URL(originHeader).host.toLowerCase();
        if (originHost && requestHost && originHost !== requestHost) {
          crossSite = true;
        }
      } catch {
        // Keep Lax when Origin is unparseable
      }
    }
  }

  return {
    httpOnly: true,
    secure,
    sameSite: (secure && crossSite ? "None" : "Lax") as "None" | "Lax",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
