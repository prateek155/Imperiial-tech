import { and, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  adminAuditLogs,
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminSessions,
  adminUserRoles,
  adminUsers,
  contactSubmissions,
  seedAdminRbac,
  startups,
  websiteSettings,
} from "@imperiial/database";
import { ADMIN_PERMISSION_KEYS, ADMIN_ROLE_KEYS } from "@imperiial/types";
import type { ApiEnv } from "../env";
import { auditAdminRequest, getDatabase, recordAdminAudit, requireAdmin, requirePermission } from "../lib/admin-access";
import { jsonError, parseJsonBody, uuidSchema } from "../lib/http";

export const systemAdminRoutes = new Hono<ApiEnv>();

const createAdminUserSchema = z.object({
  firebaseUid: z.string().trim().min(6).max(128),
  email: z.string().trim().email().max(320),
  displayName: z.string().trim().max(160).nullable().optional(),
  roleKeys: z.array(z.enum(ADMIN_ROLE_KEYS)).min(1).max(6),
}).strict();

const updateAdminUserSchema = z.object({
  displayName: z.string().trim().max(160).nullable().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  roleKeys: z.array(z.enum(ADMIN_ROLE_KEYS)).min(1).max(6).optional(),
}).strict();

const updateRolePermissionsSchema = z.object({
  permissionKeys: z.array(z.enum(ADMIN_PERMISSION_KEYS)).min(1).max(64),
}).strict();

const systemSettingsSchema = z.object({
  maintenanceMode: z.boolean().default(false),
  allowOwnerRegistrations: z.boolean().default(true),
  supportEmail: z.string().trim().email().max(254).default("support@imperiialco.tech"),
  cityDefaultView: z.enum(["3d", "map", "list"]).default("3d"),
  auditRetentionDays: z.number().int().min(30).max(3650).default(365),
}).strict();

systemAdminRoutes.get("/users", requireAdmin, auditAdminRequest, requirePermission("admin.users.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [users, userRoles, roles] = await Promise.all([
      database.select().from(adminUsers).orderBy(desc(adminUsers.createdAt)).limit(200),
      database.select().from(adminUserRoles),
      database.select({ id: adminRoles.id, key: adminRoles.key, name: adminRoles.name }).from(adminRoles),
    ]);
    const roleById = new Map(roles.map((role) => [role.id, role]));
    return context.json({
      success: true as const,
      data: users.map((user) => ({
        ...user,
        roles: userRoles
          .filter((assignment) => assignment.adminUserId === user.id)
          .map((assignment) => roleById.get(assignment.roleId))
          .filter(Boolean),
      })),
    });
  } catch {
    return jsonError(context, "SYSTEM_UNAVAILABLE", "Administrator accounts could not be loaded.", 503);
  }
});

systemAdminRoutes.post("/users", requireAdmin, auditAdminRequest, requirePermission("admin.users.manage"), async (context) => {
  const parsed = await parseJsonBody(context, createAdminUserSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    await seedAdminRbac(database);
    const roles = await database.select().from(adminRoles).where(inArray(adminRoles.key, parsed.data.roleKeys));
    if (roles.length !== parsed.data.roleKeys.length) {
      return jsonError(context, "INVALID_ROLE", "One or more selected roles were not found.", 400);
    }

    const created = await database.transaction(async (tx) => {
      const [user] = await tx.insert(adminUsers).values({
        firebaseUid: parsed.data.firebaseUid,
        email: parsed.data.email.toLowerCase(),
        displayName: parsed.data.displayName ?? null,
        status: "ACTIVE",
        isInitialSuperAdmin: false,
      }).returning();
      if (!user) return null;
      await tx.insert(adminUserRoles).values(roles.map((role) => ({ adminUserId: user.id, roleId: role.id })));
      return user;
    });
    if (!created) return jsonError(context, "CREATE_FAILED", "Administrator could not be created.", 503);

    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "system.admin_user.created",
      resource: "admin_user",
      resourceId: created.id,
      metadata: { email: created.email, roles: parsed.data.roleKeys.join(",") },
    });
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "USER_EXISTS" : "CREATE_FAILED", duplicate ? "An administrator with this Firebase UID or email already exists." : "Administrator could not be provisioned.", duplicate ? 409 : 400);
  }
});

systemAdminRoutes.patch("/users/:id", requireAdmin, auditAdminRequest, requirePermission("admin.users.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid administrator ID.");
  const parsed = await parseJsonBody(context, updateAdminUserSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const [existing] = await database.select().from(adminUsers).where(eq(adminUsers.id, id.data)).limit(1);
    if (!existing) return jsonError(context, "NOT_FOUND", "Administrator not found.", 404);
    if (existing.isInitialSuperAdmin && parsed.data.status === "SUSPENDED") {
      return jsonError(context, "PROTECTED_ADMIN", "The initial Super Admin account cannot be suspended.", 409);
    }

    await database.transaction(async (tx) => {
      await tx.update(adminUsers).set({
        ...(parsed.data.displayName !== undefined ? { displayName: parsed.data.displayName } : {}),
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        updatedAt: new Date(),
      }).where(eq(adminUsers.id, id.data));

      if (parsed.data.status === "SUSPENDED") {
        await tx.update(adminSessions).set({ revokedAt: new Date() }).where(and(
          eq(adminSessions.adminUserId, id.data),
          isNull(adminSessions.revokedAt),
        ));
      }

      if (parsed.data.roleKeys) {
        if (existing.isInitialSuperAdmin && !parsed.data.roleKeys.includes("SUPER_ADMIN")) {
          throw new Error("SUPER_ADMIN_REQUIRED");
        }
        const roles = await tx.select().from(adminRoles).where(inArray(adminRoles.key, parsed.data.roleKeys));
        await tx.delete(adminUserRoles).where(eq(adminUserRoles.adminUserId, id.data));
        await tx.insert(adminUserRoles).values(roles.map((role) => ({ adminUserId: id.data, roleId: role.id })));
      }
    });

    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "system.admin_user.updated",
      resource: "admin_user",
      resourceId: id.data,
      metadata: { status: parsed.data.status ?? existing.status },
    });
    return context.json({ success: true as const, message: "Administrator updated." });
  } catch (error) {
    if (error instanceof Error && error.message === "SUPER_ADMIN_REQUIRED") {
      return jsonError(context, "PROTECTED_ADMIN", "The initial Super Admin must keep the SUPER_ADMIN role.", 409);
    }
    return jsonError(context, "UPDATE_FAILED", "Administrator could not be updated.", 400);
  }
});

systemAdminRoutes.get("/roles", requireAdmin, auditAdminRequest, requirePermission("admin.roles.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    await seedAdminRbac(database);
    const [roles, permissions, grants] = await Promise.all([
      database.select().from(adminRoles).orderBy(adminRoles.name),
      database.select().from(adminPermissions).orderBy(adminPermissions.module, adminPermissions.key),
      database.select().from(adminRolePermissions),
    ]);
    const permissionMap = new Map(permissions.map((permission) => [permission.id, permission.key]));
    return context.json({
      success: true as const,
      data: {
        roles: roles.map((role) => ({
          ...role,
          permissions: grants
            .filter((grant) => grant.roleId === role.id)
            .map((grant) => permissionMap.get(grant.permissionId))
            .filter((key): key is string => Boolean(key)),
        })),
        permissions,
      },
    });
  } catch {
    return jsonError(context, "SYSTEM_UNAVAILABLE", "Roles and permissions could not be loaded.", 503);
  }
});

systemAdminRoutes.put("/roles/:id/permissions", requireAdmin, auditAdminRequest, requirePermission("admin.roles.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid role ID.");
  const parsed = await parseJsonBody(context, updateRolePermissionsSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const [role] = await database.select().from(adminRoles).where(eq(adminRoles.id, id.data)).limit(1);
    if (!role) return jsonError(context, "NOT_FOUND", "Role not found.", 404);
    if (role.key === "SUPER_ADMIN") {
      return jsonError(context, "PROTECTED_ROLE", "SUPER_ADMIN permissions are locked to preserve full system recovery.", 409);
    }

    const permissions = await database.select().from(adminPermissions).where(inArray(adminPermissions.key, parsed.data.permissionKeys));
    await database.transaction(async (tx) => {
      await tx.delete(adminRolePermissions).where(eq(adminRolePermissions.roleId, role.id));
      await tx.insert(adminRolePermissions).values(permissions.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })));
    });

    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "system.role.permissions_updated",
      resource: "admin_role",
      resourceId: role.id,
      metadata: { roleKey: role.key, count: permissions.length },
    });
    return context.json({ success: true as const, message: "Role permissions updated." });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "Role permissions could not be updated.", 400);
  }
});

systemAdminRoutes.get("/audit-logs", requireAdmin, auditAdminRequest, requirePermission("audit.read"), async (context) => {
  const page = Math.max(1, Number(context.req.query("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(10, Number(context.req.query("pageSize") ?? 40) || 40));
  try {
    const database = getDatabase(context.env);
    const [rows, totalRows, users] = await Promise.all([
      database.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      database.select({ value: count() }).from(adminAuditLogs),
      database.select({ id: adminUsers.id, email: adminUsers.email, displayName: adminUsers.displayName }).from(adminUsers),
    ]);
    const userMap = new Map(users.map((user) => [user.id, user]));
    const total = Number(totalRows[0]?.value ?? 0);
    return context.json({
      success: true as const,
      data: {
        items: rows.map((row) => ({
          ...row,
          actor: row.adminUserId ? userMap.get(row.adminUserId) ?? null : null,
        })),
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch {
    return jsonError(context, "AUDIT_UNAVAILABLE", "Audit logs are temporarily unavailable.", 503);
  }
});

systemAdminRoutes.get("/notifications", requireAdmin, auditAdminRequest, requirePermission("dashboard.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [pendingStartups, unreadInquiries] = await Promise.all([
      database.select({
        id: startups.id,
        name: startups.name,
        applicationStatus: startups.applicationStatus,
        createdAt: startups.createdAt,
      }).from(startups).where(and(
        or(eq(startups.applicationStatus, "PENDING"), eq(startups.applicationStatus, "INFO_REQUESTED")),
        isNull(startups.deletedAt),
      )).orderBy(desc(startups.createdAt)).limit(15),
      database.select({
        id: contactSubmissions.id,
        name: contactSubmissions.name,
        subject: contactSubmissions.subject,
        createdAt: contactSubmissions.createdAt,
      }).from(contactSubmissions).where(eq(contactSubmissions.isRead, false)).orderBy(desc(contactSubmissions.createdAt)).limit(15),
    ]);

    const notifications = [
      ...pendingStartups.map((item) => ({
        id: `startup-${item.id}`,
        kind: "startup_application" as const,
        title: `${item.name} awaits review`,
        detail: `Status: ${item.applicationStatus}`,
        href: "/admin/hub/applications",
        createdAt: item.createdAt,
      })),
      ...unreadInquiries.map((item) => ({
        id: `inquiry-${item.id}`,
        kind: "contact_inquiry" as const,
        title: `Unread inquiry from ${item.name}`,
        detail: item.subject,
        href: "/admin/website/inquiries",
        createdAt: item.createdAt,
      })),
    ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());

    return context.json({ success: true as const, data: notifications });
  } catch {
    return jsonError(context, "NOTIFICATIONS_UNAVAILABLE", "Notifications are temporarily unavailable.", 503);
  }
});

systemAdminRoutes.get("/settings", requireAdmin, auditAdminRequest, requirePermission("settings.read"), async (context) => {
  try {
    const [setting] = await getDatabase(context.env).select().from(websiteSettings).where(eq(websiteSettings.key, "system")).limit(1);
    return context.json({ success: true as const, data: setting?.publishedValue ?? {} });
  } catch {
    return jsonError(context, "SETTINGS_UNAVAILABLE", "System settings are temporarily unavailable.", 503);
  }
});

systemAdminRoutes.put("/settings", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
  const parsed = await parseJsonBody(context, systemSettingsSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    await database.insert(websiteSettings).values({
      key: "system",
      draftValue: parsed.data,
      publishedValue: parsed.data,
      updatedBy: adminId,
    }).onConflictDoUpdate({
      target: websiteSettings.key,
      set: { draftValue: parsed.data, publishedValue: parsed.data, updatedBy: adminId, updatedAt: new Date() },
    });
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "system.settings.updated",
      resource: "website_settings",
      resourceId: "system",
    });
    return context.json({ success: true as const, message: "System settings saved." });
  } catch {
    return jsonError(context, "SAVE_FAILED", "System settings could not be saved.", 503);
  }
});
