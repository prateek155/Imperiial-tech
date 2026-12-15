import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  adminAuditLogs,
  adminSessions,
  adminUsers,
} from "@imperiial/database";
import type { ApiEnv } from "../env";
import {
  auditAdminRequest,
  clearAdminSessionCookie,
  createSessionToken,
  getDatabase,
  hashSessionToken,
  loadAdminPrincipal,
  requireAdmin,
  SESSION_MAX_AGE_SECONDS,
  setAdminSessionCookie,
} from "../lib/admin-access";
import { verifyFirebaseIdToken } from "../lib/firebase-token";
import { checkAuthRateLimit, type RateLimitStore } from "../lib/rate-limit";

export function createAdminAuthRoutes(deps: { rateLimitStore?: RateLimitStore } = {}) {
  const routes = new Hono<ApiEnv>();

  routes.post("/session", async (context) => {
    context.header("Cache-Control", "no-store");
    const ip = (context.req.header("cf-connecting-ip") ?? context.req.header("x-forwarded-for")?.split(",")[0]?.trim()) || "unknown";
    const rate = await checkAuthRateLimit(context.env, {
      scope: "admin-login",
      ip,
      limit: 10,
      windowSeconds: 900,
      storeOverride: deps.rateLimitStore,
    });
    if (!rate.allowed) {
      context.header("Retry-After", String(rate.retryAfterSeconds));
      return context.json({
        success: false as const,
        error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Try again shortly." },
      }, 429);
    }

    const projectId = context.env?.FIREBASE_PROJECT_ID;
    if (!projectId || !context.env?.DATABASE_URL) {
    return context.json({
      success: false as const,
      error: { code: "AUTH_UNAVAILABLE", message: "Admin authentication is not configured." },
    }, 503);
  }

  let idToken = "";
  try {
    const body = await context.req.json<{ idToken?: unknown }>();
    if (typeof body.idToken === "string" && body.idToken.length <= 8192) {
      idToken = body.idToken;
    }
  } catch {
    // Return the same response as any other invalid sign-in attempt.
  }
  if (!idToken) {
    return context.json({
      success: false as const,
      error: { code: "INVALID_CREDENTIALS", message: "The email or password is incorrect." },
    }, 401);
  }

  let identity;
  try {
    identity = await verifyFirebaseIdToken(idToken, projectId);
  } catch {
    return context.json({
      success: false as const,
      error: { code: "INVALID_CREDENTIALS", message: "The email or password is incorrect." },
    }, 401);
  }

  if (!identity.emailVerified) {
    return context.json({
      success: false as const,
      error: { code: "EMAIL_NOT_VERIFIED", message: "Verify this email address before signing in." },
    }, 403);
  }

  try {
    const database = getDatabase(context.env);
    const [admin] = await database
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(and(
        eq(adminUsers.firebaseUid, identity.uid),
        eq(adminUsers.email, identity.email),
        eq(adminUsers.status, "ACTIVE"),
      ))
      .limit(1);

    if (!admin) {
      return context.json({
        success: false as const,
        error: { code: "ADMIN_ACCESS_REQUIRED", message: "This account is not provisioned for admin access." },
      }, 403);
    }

    const principal = await loadAdminPrincipal(database, admin.id);
    if (!principal || principal.roles.length === 0) {
      return context.json({
        success: false as const,
        error: { code: "ADMIN_ACCESS_REQUIRED", message: "This account is not provisioned for admin access." },
      }, 403);
    }

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
    await database.insert(adminSessions).values({
      adminUserId: admin.id,
      tokenHash: await hashSessionToken(token),
      expiresAt,
    });
    await database.update(adminUsers)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(adminUsers.id, admin.id));
    await database.insert(adminAuditLogs).values({
      adminUserId: admin.id,
      event: "auth.session.created",
      resource: "admin-session",
      outcome: "SUCCESS",
      requestId: context.req.header("cf-ray")?.slice(0, 128),
    });

    setAdminSessionCookie(context, token);
    return context.json({ success: true as const, data: principal, message: "Admin session created." });
  } catch {
    context.header("Cache-Control", "no-store");
    return context.json({
      success: false as const,
      error: { code: "AUTH_UNAVAILABLE", message: "Admin authentication is temporarily unavailable." },
    }, 503);
  }
});

  routes.get("/me", requireAdmin, auditAdminRequest, (context) => {
    context.header("Cache-Control", "no-store");
    return context.json({
      success: true as const,
      data: context.get("admin"),
      message: "Admin session is active.",
    });
  });

  routes.post("/logout", requireAdmin, auditAdminRequest, async (context) => {
    context.header("Cache-Control", "no-store");
    await getDatabase(context.env)
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(eq(adminSessions.id, context.get("adminSessionId")));
    clearAdminSessionCookie(context);
    return context.json({ success: true as const, message: "Admin session ended." });
  });

  return routes;
}

export const adminAuthRoutes = createAdminAuthRoutes();
