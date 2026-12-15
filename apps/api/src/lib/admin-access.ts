import { and, eq, gt, isNull } from "drizzle-orm";
import { getCookie, setCookie } from "hono/cookie";
import type { Context, MiddlewareHandler } from "hono";
import type { AdminPermissionKey } from "@imperiial/types";
import {
  adminPermissions,
  adminAuditLogs,
  adminRolePermissions,
  adminRoles,
  adminSessions,
  adminUserRoles,
  adminUsers,
  createDatabase,
  type Database,
} from "@imperiial/database";
import type { ApiEnv, Bindings } from "../env";
import { isHttpsRequest, sessionCookieOptions } from "./http";

const SESSION_LIFETIME_SECONDS = 60 * 60 * 8;
const SESSION_COOKIE = "imperiial_admin_session";
const SECURE_SESSION_COOKIE = "__Host-imperiial_admin_session";

export function getDatabase(bindings: Bindings): Database {
  if (!bindings.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }
  return createDatabase(bindings.DATABASE_URL);
}

export function sessionCookieName(context: Context<ApiEnv>): string {
  return isHttpsRequest(context)
    ? SECURE_SESSION_COOKIE
    : SESSION_COOKIE;
}

export function setAdminSessionCookie(context: Context<ApiEnv>, token: string): void {
  setCookie(context, sessionCookieName(context), token, sessionCookieOptions(context, SESSION_LIFETIME_SECONDS));
}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function loadAdminPrincipal(database: Database, adminUserId: string) {
  const [admin] = await database
    .select({
      id: adminUsers.id,
      email: adminUsers.email,
      displayName: adminUsers.displayName,
    })
    .from(adminUsers)
    .where(and(eq(adminUsers.id, adminUserId), eq(adminUsers.status, "ACTIVE")))
    .limit(1);

  if (!admin) return null;

  const roleRows = await database
    .select({ key: adminRoles.key })
    .from(adminUserRoles)
    .innerJoin(adminRoles, eq(adminRoles.id, adminUserRoles.roleId))
    .where(eq(adminUserRoles.adminUserId, adminUserId));

  const permissionRows = await database
    .select({ key: adminPermissions.key })
    .from(adminUserRoles)
    .innerJoin(adminRolePermissions, eq(adminRolePermissions.roleId, adminUserRoles.roleId))
    .innerJoin(adminPermissions, eq(adminPermissions.id, adminRolePermissions.permissionId))
    .where(eq(adminUserRoles.adminUserId, adminUserId));

  return {
    ...admin,
    roles: [...new Set(roleRows.map((row) => row.key))],
    permissions: [...new Set(permissionRows.map((row) => row.key))] as AdminPermissionKey[],
  };
}

function unauthorized(context: Context<ApiEnv>) {
  context.header("Cache-Control", "no-store");
  return context.json({
    success: false as const,
    error: { code: "UNAUTHORIZED", message: "Sign in with an authorized admin account." },
  }, 401);
}

export const requireAdmin: MiddlewareHandler<ApiEnv> = async (context, next) => {
  const token = getCookie(context, sessionCookieName(context));
  if (!token || token.length > 256) return unauthorized(context);

  try {
    const database = getDatabase(context.env);
    const tokenHash = await hashSessionToken(token);
    const [session] = await database
      .select({
        sessionId: adminSessions.id,
        adminUserId: adminUsers.id,
      })
      .from(adminSessions)
      .innerJoin(adminUsers, eq(adminUsers.id, adminSessions.adminUserId))
      .where(and(
        eq(adminSessions.tokenHash, tokenHash),
        isNull(adminSessions.revokedAt),
        gt(adminSessions.expiresAt, new Date()),
        eq(adminUsers.status, "ACTIVE"),
      ))
      .limit(1);

    if (!session) return unauthorized(context);

    const principal = await loadAdminPrincipal(database, session.adminUserId);
    if (!principal || principal.roles.length === 0) return unauthorized(context);

    await database.update(adminSessions)
      .set({ lastSeenAt: new Date() })
      .where(eq(adminSessions.id, session.sessionId));

    context.set("admin", principal);
    context.set("adminSessionId", session.sessionId);
    await next();
  } catch {
    context.header("Cache-Control", "no-store");
    return context.json({
      success: false as const,
      error: { code: "AUTH_UNAVAILABLE", message: "Admin authentication is temporarily unavailable." },
    }, 503);
  }
};

export function requirePermission(permission: AdminPermissionKey): MiddlewareHandler<ApiEnv> {
  return async (context, next) => {
    const admin = context.get("admin");
    if (!admin?.permissions.includes(permission)) {
      return context.json({
        success: false as const,
        error: { code: "FORBIDDEN", message: "You do not have permission to access this resource." },
      }, 403);
    }
    await next();
  };
}

export const auditAdminRequest: MiddlewareHandler<ApiEnv> = async (context, next) => {
  const admin = context.get("admin");
  if (!admin) return;

  let auditId: string;
  try {
    const [entry] = await getDatabase(context.env).insert(adminAuditLogs).values({
      adminUserId: admin.id,
      event: `${context.req.method.toUpperCase()} ${new URL(context.req.url).pathname}`.slice(0, 120),
      resource: new URL(context.req.url).pathname.slice(0, 120),
      outcome: "PENDING",
      requestId: context.req.header("cf-ray")?.slice(0, 128),
    }).returning({ id: adminAuditLogs.id });
    if (!entry) throw new Error("Admin audit entry was not created.");
    auditId = entry.id;
  } catch (error) {
    console.error("Admin audit log write failed", error);
    context.header("Cache-Control", "no-store");
    context.res = context.json({
      success: false as const,
      error: { code: "AUDIT_UNAVAILABLE", message: "This admin request could not be recorded." },
    }, 503);
    return;
  }

  await next();
  try {
    await getDatabase(context.env).update(adminAuditLogs)
      .set({ outcome: context.res.status >= 400 ? "DENIED" : "SUCCESS" })
      .where(eq(adminAuditLogs.id, auditId));
  } catch (error) {
    console.error("Admin audit result update failed", error);
  }
};

export function clearAdminSessionCookie(context: Context<ApiEnv>): void {
  setCookie(context, sessionCookieName(context), "", sessionCookieOptions(context, 0));
}

export const SESSION_MAX_AGE_SECONDS = SESSION_LIFETIME_SECONDS;

export async function recordAdminAudit(
  database: Database,
  input: {
    adminUserId: string;
    event: string;
    resource: string;
    resourceId?: string | null;
    outcome?: "SUCCESS" | "DENIED";
    metadata?: Record<string, string | number | boolean | null>;
    requestId?: string | undefined;
  },
): Promise<void> {
  try {
    await database.insert(adminAuditLogs).values({
      adminUserId: input.adminUserId,
      event: input.event.slice(0, 120),
      resource: input.resource.slice(0, 120),
      resourceId: input.resourceId ? input.resourceId.slice(0, 160) : null,
      outcome: input.outcome ?? "SUCCESS",
      metadata: input.metadata ?? null,
      requestId: input.requestId?.slice(0, 128),
    });
  } catch (error) {
    console.error("Structured admin audit insert failed", error);
  }
}
