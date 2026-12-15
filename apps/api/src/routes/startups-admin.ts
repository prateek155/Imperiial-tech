import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  cityBuildings,
  cityBuildingTemplates,
  cityDistricts,
  cityPlotHistory,
  cityPlots,
  startupOwners,
  startups,
} from "@imperiial/database";
import type { ApiEnv } from "../env";
import { auditAdminRequest, getDatabase, recordAdminAudit, requireAdmin, requirePermission } from "../lib/admin-access";
import { dispatchEmailBackground, sendTemplatedEmail } from "../lib/email/email-service";
import { hexColorSchema, httpsUrlSchema, jsonError, nullableUuid, parseJsonBody, slugSchema, uuidSchema } from "../lib/http";

export const startupsAdminRoutes = new Hono<ApiEnv>();

const startupEditSchema = z.object({
  name: z.string().trim().min(1).max(180),
  slug: slugSchema,
  tagline: z.string().trim().min(1).max(280),
  description: z.string().trim().max(20000).default(""),
  industry: z.string().trim().min(1).max(120),
  foundedYear: z.number().int().min(1900).max(2100).nullable().optional(),
  founderInfo: z.string().trim().max(5000).default(""),
  teamInfo: z.string().trim().max(5000).default(""),
  productsServices: z.array(z.string().trim().min(1).max(160)).max(30).default([]),
  websiteUrl: httpsUrlSchema.nullable().optional(),
  socialLinks: z.array(z.object({ label: z.string().trim().min(1).max(60), href: httpsUrlSchema }).strict()).max(10).default([]),
  contactEmail: z.string().trim().email().max(320).or(z.literal("")).default(""),
  logoMediaId: nullableUuid,
  coverMediaId: nullableUuid,
}).strict();

const reviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "INFO_REQUESTED"]),
  reviewNotes: z.string().trim().max(4000).default(""),
  verified: z.boolean().optional(),
  publishNow: z.boolean().default(false),
}).strict();

const allocateSchema = z.object({
  plotId: uuidSchema,
  templateId: uuidSchema,
  nameboardText: z.string().trim().max(180).optional(),
  customColor: hexColorSchema.nullable().optional(),
  publishBuilding: z.boolean().default(true),
}).strict();

startupsAdminRoutes.get("/owners", requireAdmin, auditAdminRequest, requirePermission("startups.read"), async (context) => {
  try {
    const rows = await getDatabase(context.env).select({
      id: startupOwners.id,
      email: startupOwners.email,
      displayName: startupOwners.displayName,
      companyRole: startupOwners.companyRole,
      status: startupOwners.status,
      lastLoginAt: startupOwners.lastLoginAt,
      createdAt: startupOwners.createdAt,
    }).from(startupOwners).orderBy(desc(startupOwners.createdAt)).limit(200);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "OWNERS_UNAVAILABLE", "Startup owners could not be loaded.", 503);
  }
});

startupsAdminRoutes.patch("/owners/:id", requireAdmin, auditAdminRequest, requirePermission("startups.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid owner ID.");
  const parsed = await parseJsonBody(context, z.object({
    status: z.enum(["ACTIVE", "SUSPENDED"]),
  }).strict());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const [updated] = await database.update(startupOwners).set({
      status: parsed.data.status,
      updatedAt: new Date(),
    }).where(eq(startupOwners.id, id.data)).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Owner account not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "startup.owner.status",
      resource: "startup_owner",
      resourceId: updated.id,
      metadata: { status: updated.status },
    });
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "Owner status could not be updated.", 400);
  }
});

startupsAdminRoutes.get("/", requireAdmin, auditAdminRequest, requirePermission("startups.read"), async (context) => {
  const q = context.req.query("q")?.trim().slice(0, 100);
  const status = context.req.query("status")?.trim();
  const industry = context.req.query("industry")?.trim().slice(0, 80);
  try {
    const database = getDatabase(context.env);
    const filters = [isNull(startups.deletedAt)];
    if (q) filters.push(or(ilike(startups.name, `%${q}%`), ilike(startups.slug, `%${q}%`), ilike(startups.tagline, `%${q}%`)) as typeof filters[number]);
    if (status && ["PENDING", "INFO_REQUESTED", "APPROVED", "REJECTED", "SUSPENDED"].includes(status)) {
      filters.push(eq(startups.applicationStatus, status as "PENDING" | "INFO_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED"));
    }
    if (industry) filters.push(eq(startups.industry, industry));

    const [rows, owners, plots, buildings] = await Promise.all([
      database.select().from(startups).where(and(...filters)).orderBy(desc(startups.updatedAt)).limit(200),
      database.select({ id: startupOwners.id, email: startupOwners.email, displayName: startupOwners.displayName }).from(startupOwners),
      database.select({ id: cityPlots.id, plotNumber: cityPlots.plotNumber, districtId: cityPlots.districtId, assignedStartupId: cityPlots.assignedStartupId, status: cityPlots.status })
        .from(cityPlots).where(isNull(cityPlots.deletedAt)),
      database.select({
        id: cityBuildings.id,
        plotId: cityBuildings.plotId,
        startupId: cityBuildings.startupId,
        templateId: cityBuildings.templateId,
        nameboardText: cityBuildings.nameboardText,
        customColor: cityBuildings.customColor,
        customConfig: cityBuildings.customConfig,
        isPublished: cityBuildings.isPublished,
      })
        .from(cityBuildings).where(isNull(cityBuildings.deletedAt)),
    ]);

    const ownerMap = new Map(owners.map((owner) => [owner.id, owner]));
    const plotByStartup = new Map(plots.filter((plot) => plot.assignedStartupId).map((plot) => [plot.assignedStartupId!, plot]));
    const buildingByStartup = new Map(buildings.filter((building) => building.startupId).map((building) => [building.startupId!, building]));

    return context.json({
      success: true as const,
      data: rows.map((row) => {
        const match = row.requestedPlotNotes?.match(/\[Building Template:[^|\]]+\|\s*([0-9a-f-]{36})\]/i);
        return {
          ...row,
          requestedTemplateId: match?.[1] ?? null,
          owner: ownerMap.get(row.ownerId) ?? null,
          plot: plotByStartup.get(row.id) ?? null,
          building: buildingByStartup.get(row.id) ?? null,
        };
      }),
    });
  } catch {
    return jsonError(context, "STARTUPS_UNAVAILABLE", "Startups could not be loaded.", 503);
  }
});

startupsAdminRoutes.patch("/:id", requireAdmin, auditAdminRequest, requirePermission("startups.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  const parsed = await parseJsonBody(context, startupEditSchema.partial());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const [updated] = await database.update(startups).set({
      ...parsed.data,
      updatedAt: new Date(),
    }).where(and(eq(startups.id, id.data), isNull(startups.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Startup not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "startup.updated",
      resource: "startup",
      resourceId: updated.id,
      metadata: { slug: updated.slug },
    });
    return context.json({ success: true as const, data: updated });
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "SLUG_EXISTS" : "UPDATE_FAILED", duplicate ? "This startup slug is already taken." : "Startup could not be updated.", duplicate ? 409 : 400);
  }
});

startupsAdminRoutes.post("/:id/review", requireAdmin, auditAdminRequest, requirePermission("verification.review"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  const parsed = await parseJsonBody(context, reviewSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const isApproved = parsed.data.decision === "APPROVED";
    const [updated] = await database.update(startups).set({
      applicationStatus: parsed.data.decision,
      reviewNotes: parsed.data.reviewNotes,
      verified: parsed.data.verified ?? isApproved,
      isPublished: isApproved ? parsed.data.publishNow : false,
      publishedAt: isApproved && parsed.data.publishNow ? new Date() : null,
      reviewedBy: adminId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    }).where(and(eq(startups.id, id.data), isNull(startups.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Startup application not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: `startup.application.${parsed.data.decision.toLowerCase()}`,
      resource: "startup",
      resourceId: updated.id,
      metadata: { decision: parsed.data.decision, isPublished: updated.isPublished },
    });
    const [owner] = await database.select({ email: startupOwners.email, displayName: startupOwners.displayName })
      .from(startupOwners).where(eq(startupOwners.id, updated.ownerId)).limit(1);
    if (owner) {
      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      const tplKey = parsed.data.decision === "APPROVED"
        ? "startup_approved"
        : parsed.data.decision === "REJECTED"
          ? "startup_rejected"
          : "startup_info_requested";
      await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
        to: owner.email,
        templateKey: tplKey,
        variables: {
          ownerName: owner.displayName || owner.email,
          startupName: updated.name,
          applicationStatus: updated.applicationStatus,
          reviewNotes: updated.reviewNotes || "No additional notes provided.",
          dashboardUrl: `${siteOrigin}/startup-hub/portal`,
        },
        adminUserId: adminId,
      }));
      if (isApproved && updated.isPublished) {
        await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "startup_published",
          variables: {
            ownerName: owner.displayName || owner.email,
            startupName: updated.name,
            dashboardUrl: `${siteOrigin}/startup/${updated.slug}`,
          },
          adminUserId: adminId,
        }));
      }
    }
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "REVIEW_FAILED", "Application review could not be saved.", 400);
  }
});

startupsAdminRoutes.post("/:id/publish", requireAdmin, auditAdminRequest, requirePermission("startups.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  try {
    const database = getDatabase(context.env);
    const [existing] = await database.select({ applicationStatus: startups.applicationStatus })
      .from(startups).where(and(eq(startups.id, id.data), isNull(startups.deletedAt))).limit(1);
    if (!existing) return jsonError(context, "NOT_FOUND", "Startup not found.", 404);
    if (existing.applicationStatus !== "APPROVED") {
      return jsonError(context, "APPROVAL_REQUIRED", "Approve the startup application before publishing it.", 409);
    }
    const [updated] = await database.update(startups).set({
      isPublished: true,
      publishedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(startups.id, id.data)).returning();
    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "startup.published",
      resource: "startup",
      resourceId: id.data,
    });
    if (updated) {
      const [owner] = await database.select({ email: startupOwners.email, displayName: startupOwners.displayName })
        .from(startupOwners).where(eq(startupOwners.id, updated.ownerId)).limit(1);
      if (owner) {
        const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
        await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "startup_published",
          variables: {
            ownerName: owner.displayName || owner.email,
            startupName: updated.name,
            dashboardUrl: `${siteOrigin}/startup/${updated.slug}`,
          },
          adminUserId: context.get("admin").id,
        }));
      }
    }
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "PUBLISH_FAILED", "Startup could not be published.", 400);
  }
});

startupsAdminRoutes.post("/:id/unpublish", requireAdmin, auditAdminRequest, requirePermission("startups.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  try {
    const database = getDatabase(context.env);
    const [updated] = await database.update(startups).set({
      isPublished: false,
      updatedAt: new Date(),
    }).where(and(eq(startups.id, id.data), isNull(startups.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Startup not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: "startup.unpublished",
      resource: "startup",
      resourceId: id.data,
    });
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UNPUBLISH_FAILED", "Startup could not be unpublished.", 400);
  }
});

startupsAdminRoutes.post("/:id/status", requireAdmin, auditAdminRequest, requirePermission("startups.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  const parsed = await parseJsonBody(context, z.object({ action: z.enum(["SUSPEND", "REACTIVATE"]) }).strict());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const suspend = parsed.data.action === "SUSPEND";
    const [updated] = await database.update(startups).set({
      applicationStatus: suspend ? "SUSPENDED" : "APPROVED",
      isPublished: suspend ? false : undefined,
      updatedAt: new Date(),
    }).where(and(eq(startups.id, id.data), isNull(startups.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Startup not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: context.get("admin").id,
      event: suspend ? "startup.suspended" : "startup.reactivated",
      resource: "startup",
      resourceId: id.data,
    });
    const [owner] = await database.select({ email: startupOwners.email, displayName: startupOwners.displayName })
      .from(startupOwners).where(eq(startupOwners.id, updated.ownerId)).limit(1);
    if (owner) {
      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
        to: owner.email,
        templateKey: "startup_status_changed",
        variables: {
          ownerName: owner.displayName || owner.email,
          startupName: updated.name,
          applicationStatus: suspend ? "SUSPENDED" : "REACTIVATED",
          dashboardUrl: `${siteOrigin}/startup-hub/portal`,
        },
        adminUserId: context.get("admin").id,
      }));
    }
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "STATUS_FAILED", "Startup status could not be updated.", 400);
  }
});

startupsAdminRoutes.post("/:id/allocate", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  const parsed = await parseJsonBody(context, allocateSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const result = await database.transaction(async (tx) => {
      const [startup] = await tx.select().from(startups).where(and(eq(startups.id, id.data), isNull(startups.deletedAt))).limit(1);
      if (!startup) return { error: jsonError(context, "NOT_FOUND", "Startup not found.", 404) };
      if (startup.applicationStatus !== "APPROVED") {
        return { error: jsonError(context, "APPROVAL_REQUIRED", "Approve the startup before allocating a city plot and building.", 409) };
      }

      const [plot] = await tx.select().from(cityPlots).where(and(eq(cityPlots.id, parsed.data.plotId), isNull(cityPlots.deletedAt))).limit(1);
      if (!plot) return { error: jsonError(context, "PLOT_NOT_FOUND", "Plot not found.", 404) };
      if (plot.assignedStartupId && plot.assignedStartupId !== startup.id) {
        return { error: jsonError(context, "PLOT_OCCUPIED", "This plot is already assigned to another startup.", 409) };
      }

      const [existingPlot] = await tx.select({ id: cityPlots.id, plotNumber: cityPlots.plotNumber }).from(cityPlots).where(and(
        eq(cityPlots.assignedStartupId, startup.id),
        isNull(cityPlots.deletedAt),
      )).limit(1);
      if (existingPlot && existingPlot.id !== plot.id) {
        return { error: jsonError(context, "STARTUP_HAS_PLOT", `Release plot ${existingPlot.plotNumber} before assigning a new plot.`, 409) };
      }

      await tx.update(cityPlots).set({
        assignedStartupId: startup.id,
        status: "OCCUPIED",
        updatedBy: adminId,
        updatedAt: new Date(),
      }).where(eq(cityPlots.id, plot.id));

      const [existingBuilding] = await tx.select().from(cityBuildings).where(and(eq(cityBuildings.plotId, plot.id), isNull(cityBuildings.deletedAt))).limit(1);
      let building;
      if (existingBuilding) {
        const [updatedBuilding] = await tx.update(cityBuildings).set({
          startupId: startup.id,
          templateId: parsed.data.templateId,
          nameboardText: parsed.data.nameboardText || startup.name,
          customColor: parsed.data.customColor ?? existingBuilding.customColor,
          logoMediaId: startup.logoMediaId,
          isPublished: parsed.data.publishBuilding,
          updatedBy: adminId,
          updatedAt: new Date(),
        }).where(eq(cityBuildings.id, existingBuilding.id)).returning();
        building = updatedBuilding;
      } else {
        const [createdBuilding] = await tx.insert(cityBuildings).values({
          plotId: plot.id,
          startupId: startup.id,
          templateId: parsed.data.templateId,
          nameboardText: parsed.data.nameboardText || startup.name,
          customColor: parsed.data.customColor ?? null,
          logoMediaId: startup.logoMediaId,
          isPublished: parsed.data.publishBuilding,
          createdBy: adminId,
          updatedBy: adminId,
        }).returning();
        building = createdBuilding;
      }

      await tx.insert(cityPlotHistory).values({
        plotId: plot.id,
        startupId: startup.id,
        buildingId: building?.id ?? null,
        action: "ALLOCATED",
        previousStatus: plot.status,
        nextStatus: "OCCUPIED",
        notes: `Allocated to ${startup.name}`,
        actorAdminId: adminId,
      });

      return { building, startup, plotNumber: plot.plotNumber, districtId: plot.districtId };
    });

    if ("error" in result) return result.error;
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "startup.city.allocated",
      resource: "startup",
      resourceId: id.data,
      metadata: { plotId: parsed.data.plotId, templateId: parsed.data.templateId },
    });
    const [[owner], [district], [tpl]] = await Promise.all([
      database.select({ email: startupOwners.email, displayName: startupOwners.displayName }).from(startupOwners).where(eq(startupOwners.id, result.startup.ownerId)).limit(1),
      database.select({ name: cityDistricts.name }).from(cityDistricts).where(eq(cityDistricts.id, result.districtId)).limit(1),
      database.select({ name: cityBuildingTemplates.name }).from(cityBuildingTemplates).where(eq(cityBuildingTemplates.id, parsed.data.templateId)).limit(1),
    ]);
    if (owner) {
      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
        to: owner.email,
        templateKey: "plot_assigned",
        variables: {
          ownerName: owner.displayName || owner.email,
          startupName: result.startup.name,
          plotNumber: result.plotNumber,
          districtName: district?.name ?? "City District",
          buildingName: tpl?.name ?? result.building?.nameboardText ?? result.startup.name,
          dashboardUrl: `${siteOrigin}/startup-hub/portal`,
        },
        adminUserId: adminId,
      }));
    }
    return context.json({ success: true as const, data: result.building });
  } catch {
    return jsonError(context, "ALLOCATE_FAILED", "Plot and building allocation failed.", 503);
  }
});

startupsAdminRoutes.post("/:id/building-review", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid startup ID.");
  const parsed = await parseJsonBody(context, z.object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    notes: z.string().trim().max(1000).default(""),
  }).strict());
  if ("response" in parsed) return parsed.response;

  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [building] = await database.select().from(cityBuildings).where(and(
      eq(cityBuildings.startupId, id.data),
      isNull(cityBuildings.deletedAt),
    )).limit(1);
    if (!building) return jsonError(context, "NOT_FOUND", "No building assigned to this startup.", 404);

    const config = (building.customConfig ?? {}) as Record<string, unknown>;
    const pending = (config.pendingReview && typeof config.pendingReview === "object"
      ? config.pendingReview
      : null) as { nameboardText?: string; customColor?: string | null; logoMediaId?: string | null; customConfig?: Record<string, unknown> } | null;

    const nextConfig: Record<string, unknown> = {
      ...config,
      reviewStatus: parsed.data.decision,
      reviewNotes: parsed.data.notes,
      reviewedAt: new Date().toISOString(),
    };
    delete nextConfig.pendingReview;

    const [updated] = await database.update(cityBuildings).set({
      ...(parsed.data.decision === "APPROVED" && pending ? {
        nameboardText: pending.nameboardText ?? building.nameboardText,
        customColor: pending.customColor ?? building.customColor,
        logoMediaId: pending.logoMediaId !== undefined ? pending.logoMediaId : building.logoMediaId,
        isPublished: true,
      } : {}),
      customConfig: nextConfig,
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(eq(cityBuildings.id, building.id)).returning();

    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: `startup.building.${parsed.data.decision.toLowerCase()}`,
      resource: "city_building",
      resourceId: building.id,
      metadata: { startupId: id.data, decision: parsed.data.decision },
    });
    const [startup] = await database.select({ name: startups.name, ownerId: startups.ownerId })
      .from(startups).where(eq(startups.id, id.data)).limit(1);
    const [owner] = startup
      ? await database.select({ email: startupOwners.email, displayName: startupOwners.displayName })
          .from(startupOwners).where(eq(startupOwners.id, startup.ownerId)).limit(1)
      : [];
    if (startup && owner && updated) {
      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
        to: owner.email,
        templateKey: parsed.data.decision === "APPROVED" ? "building_approved" : "building_rejected",
        variables: {
          ownerName: owner.displayName || owner.email,
          startupName: startup.name,
          buildingName: updated.nameboardText,
          reviewNotes: parsed.data.notes || "Review the updated building status in your portal.",
          dashboardUrl: parsed.data.decision === "APPROVED" ? `${siteOrigin}/startup-hub/explore` : `${siteOrigin}/startup-hub/portal`,
        },
        adminUserId: adminId,
      }));
    }
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "REVIEW_FAILED", "Building customization review failed.", 503);
  }
});
