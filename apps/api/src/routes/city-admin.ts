import { and, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  adminAuditLogs,
  blogPosts,
  cityBuildingTemplates,
  cityBuildings,
  cityDistricts,
  cityPlotHistory,
  cityPlots,
  cityRoads,
  contactSubmissions,
  mediaAssets,
  products,
  services,
  startupOwners,
  startups,
  websitePages,
  websiteSettings,
} from "@imperiial/database";
import type { ApiEnv } from "../env";
import { auditAdminRequest, getDatabase, recordAdminAudit, requireAdmin, requirePermission } from "../lib/admin-access";
import { dispatchEmailBackground, sendTemplatedEmail } from "../lib/email/email-service";
import { hexColorSchema, jsonError, nullableUuid, parseJsonBody, slugSchema, uuidSchema } from "../lib/http";

export const cityAdminRoutes = new Hono<ApiEnv>();

const districtSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(160),
  industry: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(""),
  symbol: z.string().trim().min(1).max(12).default("01"),
  accent: z.enum(["blue", "cyan", "violet", "green", "amber", "pink"]).default("blue"),
  color: hexColorSchema.default("#3ca8e6"),
  imageMediaId: nullableUuid,
  centerX: z.number().finite().min(-500).max(500).default(0),
  centerZ: z.number().finite().min(-500).max(500).default(0),
  width: z.number().finite().min(10).max(200).default(38),
  depth: z.number().finite().min(10).max(200).default(34),
  position: z.number().int().min(0).max(500).default(0),
  isActive: z.boolean().default(true),
}).strict();

const roadSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(160),
  displayName: z.string().trim().min(1).max(160),
  districtId: nullableUuid,
  roadType: z.enum(["avenue", "boulevard", "street", "way", "parkway"]).default("avenue"),
  posX: z.number().finite().min(-500).max(500).default(0),
  posZ: z.number().finite().min(-500).max(500).default(0),
  width: z.number().finite().min(2).max(40).default(6),
  length: z.number().finite().min(5).max(400).default(40),
  rotation: z.number().finite().min(-Math.PI * 2).max(Math.PI * 2).default(0),
  position: z.number().int().min(0).max(500).default(0),
  isActive: z.boolean().default(true),
}).strict();

const plotSchema = z.object({
  plotNumber: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9-]+$/, "Plot numbers may only contain letters, numbers, and hyphens."),
  districtId: uuidSchema,
  roadId: nullableUuid,
  posX: z.number().finite().min(-500).max(500).default(0),
  posZ: z.number().finite().min(-500).max(500).default(0),
  width: z.number().finite().min(4).max(100).default(12),
  depth: z.number().finite().min(4).max(100).default(12),
  rotation: z.number().finite().min(-Math.PI * 2).max(Math.PI * 2).default(0),
  status: z.enum(["AVAILABLE", "RESERVED", "PENDING_APPROVAL", "OCCUPIED", "INACTIVE"]).default("AVAILABLE"),
}).strict();

const templateSchema = z.object({
  key: slugSchema,
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).default("Commercial"),
  width: z.number().finite().min(3).max(60).default(8),
  depth: z.number().finite().min(3).max(60).default(8),
  height: z.number().finite().min(3).max(120).default(12),
  floors: z.number().int().min(1).max(80).default(5),
  defaultColor: hexColorSchema.default("#3ca8e6"),
  facadeConfig: z.record(z.string(), z.unknown()).default({}),
  modelMediaId: nullableUuid,
  previewMediaId: nullableUuid,
  isActive: z.boolean().default(true),
}).strict();

const buildingSchema = z.object({
  plotId: uuidSchema,
  startupId: nullableUuid,
  templateId: uuidSchema,
  nameboardText: z.string().trim().max(180).default(""),
  customColor: hexColorSchema.nullable().optional(),
  logoMediaId: nullableUuid,
  customConfig: z.record(z.string(), z.unknown()).default({}),
  isPublished: z.boolean().default(false),
}).strict();

const appearanceSchema = z.object({
  skyColor: hexColorSchema.default("#08131f"),
  fogColor: hexColorSchema.default("#08131f"),
  accentColor: hexColorSchema.default("#34a7dc"),
  ambientIntensity: z.number().finite().min(0.2).max(2).default(0.72),
  landmarkTitle: z.string().trim().min(1).max(120).default("IMPERIIAL STARTUP CITY"),
  welcomeBanner: z.string().trim().max(300).default("Live city infrastructure"),
}).strict();

cityAdminRoutes.get("/overview", requireAdmin, auditAdminRequest, requirePermission("dashboard.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [
      publishedPages,
      publishedServices,
      publishedProducts,
      publishedPosts,
      totalInquiries,
      unreadInquiries,
      totalStartups,
      pendingApplications,
      approvedStartups,
      availablePlots,
      occupiedPlots,
      totalDistricts,
      totalRoads,
      totalBuildings,
      totalTemplates,
      recentAudit,
      pendingQueue,
    ] = await Promise.all([
      database.select({ value: count() }).from(websitePages).where(and(eq(websitePages.status, "PUBLISHED"), isNull(websitePages.deletedAt))),
      database.select({ value: count() }).from(services).where(and(eq(services.status, "PUBLISHED"), isNull(services.deletedAt))),
      database.select({ value: count() }).from(products).where(and(eq(products.status, "PUBLISHED"), isNull(products.deletedAt))),
      database.select({ value: count() }).from(blogPosts).where(and(eq(blogPosts.status, "PUBLISHED"), isNull(blogPosts.deletedAt))),
      database.select({ value: count() }).from(contactSubmissions),
      database.select({ value: count() }).from(contactSubmissions).where(eq(contactSubmissions.isRead, false)),
      database.select({ value: count() }).from(startups).where(isNull(startups.deletedAt)),
      database.select({ value: count() }).from(startups).where(and(eq(startups.applicationStatus, "PENDING"), isNull(startups.deletedAt))),
      database.select({ value: count() }).from(startups).where(and(eq(startups.applicationStatus, "APPROVED"), isNull(startups.deletedAt))),
      database.select({ value: count() }).from(cityPlots).where(and(eq(cityPlots.status, "AVAILABLE"), isNull(cityPlots.deletedAt))),
      database.select({ value: count() }).from(cityPlots).where(and(eq(cityPlots.status, "OCCUPIED"), isNull(cityPlots.deletedAt))),
      database.select({ value: count() }).from(cityDistricts).where(and(eq(cityDistricts.isActive, true), isNull(cityDistricts.deletedAt))),
      database.select({ value: count() }).from(cityRoads).where(and(eq(cityRoads.isActive, true), isNull(cityRoads.deletedAt))),
      database.select({ value: count() }).from(cityBuildings).where(isNull(cityBuildings.deletedAt)),
      database.select({ value: count() }).from(cityBuildingTemplates).where(and(eq(cityBuildingTemplates.isActive, true), isNull(cityBuildingTemplates.deletedAt))),
      database.select({
        id: adminAuditLogs.id,
        event: adminAuditLogs.event,
        resource: adminAuditLogs.resource,
        outcome: adminAuditLogs.outcome,
        createdAt: adminAuditLogs.createdAt,
      }).from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(8),
      database.select({
        id: startups.id,
        name: startups.name,
        industry: startups.industry,
        applicationStatus: startups.applicationStatus,
        createdAt: startups.createdAt,
      }).from(startups).where(and(
        or(eq(startups.applicationStatus, "PENDING"), eq(startups.applicationStatus, "INFO_REQUESTED")),
        isNull(startups.deletedAt),
      )).orderBy(desc(startups.createdAt)).limit(6),
    ]);

    return context.json({
      success: true as const,
      data: {
        corporate: {
          publishedPages: Number(publishedPages[0]?.value ?? 0),
          publishedServices: Number(publishedServices[0]?.value ?? 0),
          publishedProducts: Number(publishedProducts[0]?.value ?? 0),
          publishedPosts: Number(publishedPosts[0]?.value ?? 0),
          totalInquiries: Number(totalInquiries[0]?.value ?? 0),
          unreadInquiries: Number(unreadInquiries[0]?.value ?? 0),
        },
        startupHub: {
          totalStartups: Number(totalStartups[0]?.value ?? 0),
          pendingApplications: Number(pendingApplications[0]?.value ?? 0),
          approvedStartups: Number(approvedStartups[0]?.value ?? 0),
          availablePlots: Number(availablePlots[0]?.value ?? 0),
          occupiedPlots: Number(occupiedPlots[0]?.value ?? 0),
          totalDistricts: Number(totalDistricts[0]?.value ?? 0),
          totalRoads: Number(totalRoads[0]?.value ?? 0),
          totalBuildings: Number(totalBuildings[0]?.value ?? 0),
          totalTemplates: Number(totalTemplates[0]?.value ?? 0),
        },
        recentActivity: recentAudit,
        pendingApprovals: pendingQueue,
      },
    });
  } catch {
    return jsonError(context, "OVERVIEW_UNAVAILABLE", "Control Center metrics are temporarily unavailable.", 503);
  }
});

/* Districts */
cityAdminRoutes.get("/districts", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const rows = await database.select().from(cityDistricts).where(isNull(cityDistricts.deletedAt)).orderBy(cityDistricts.position, cityDistricts.name);
    const mediaRows = await database.select({ id: mediaAssets.id, publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(eq(mediaAssets.isUploaded, true));
    const mediaMap = new Map(mediaRows.map((item) => [item.id, item.publicUrl]));
    return context.json({
      success: true as const,
      data: rows.map((row) => ({ ...row, imageUrl: row.imageMediaId ? mediaMap.get(row.imageMediaId) ?? null : null })),
    });
  } catch {
    return jsonError(context, "CITY_UNAVAILABLE", "City districts could not be loaded.", 503);
  }
});

cityAdminRoutes.post("/districts", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const parsed = await parseJsonBody(context, districtSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [created] = await database.insert(cityDistricts).values({
      ...parsed.data,
      imageMediaId: parsed.data.imageMediaId ?? null,
      createdBy: adminId,
      updatedBy: adminId,
    }).returning();
    if (!created) return jsonError(context, "CREATE_FAILED", "District could not be created.", 503);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.district.created",
      resource: "city_district",
      resourceId: created.id,
      metadata: { slug: created.slug, name: created.name },
    });
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "SLUG_EXISTS" : "CREATE_FAILED", duplicate ? "A district with this slug already exists." : "District could not be created.", duplicate ? 409 : 400);
  }
});

cityAdminRoutes.patch("/districts/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid district ID.");
  const parsed = await parseJsonBody(context, districtSchema.partial());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [updated] = await database.update(cityDistricts).set({
      ...parsed.data,
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(and(eq(cityDistricts.id, id.data), isNull(cityDistricts.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "District not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.district.updated",
      resource: "city_district",
      resourceId: updated.id,
      metadata: { slug: updated.slug, isActive: updated.isActive },
    });
    return context.json({ success: true as const, data: updated });
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "SLUG_EXISTS" : "UPDATE_FAILED", duplicate ? "District slug already in use." : "District could not be updated.", duplicate ? 409 : 400);
  }
});

cityAdminRoutes.delete("/districts/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid district ID.");
  try {
    const database = getDatabase(context.env);
    const [plotCount] = await database.select({ value: count() }).from(cityPlots)
      .where(and(eq(cityPlots.districtId, id.data), isNull(cityPlots.deletedAt)));
    if (Number(plotCount?.value ?? 0) > 0) {
      return jsonError(context, "DISTRICT_HAS_PLOTS", "Archive or reassign plots in this district before removing it.", 409);
    }
    const [deleted] = await database.update(cityDistricts).set({ isActive: false, deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(cityDistricts.id, id.data), isNull(cityDistricts.deletedAt))).returning({ id: cityDistricts.id });
    if (!deleted) return jsonError(context, "NOT_FOUND", "District not found.", 404);
    return context.json({ success: true as const, data: deleted });
  } catch {
    return jsonError(context, "DELETE_FAILED", "District could not be removed.", 400);
  }
});

/* Roads */
cityAdminRoutes.get("/roads", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const rows = await database.select().from(cityRoads).where(isNull(cityRoads.deletedAt)).orderBy(cityRoads.position, cityRoads.name);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "CITY_UNAVAILABLE", "City roads could not be loaded.", 503);
  }
});

cityAdminRoutes.post("/roads", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const parsed = await parseJsonBody(context, roadSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [created] = await database.insert(cityRoads).values({
      ...parsed.data,
      districtId: parsed.data.districtId ?? null,
      createdBy: adminId,
      updatedBy: adminId,
    }).returning();
    if (!created) return jsonError(context, "CREATE_FAILED", "Road could not be created.", 503);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.road.created",
      resource: "city_road",
      resourceId: created.id,
      metadata: { slug: created.slug, name: created.displayName },
    });
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "SLUG_EXISTS" : "CREATE_FAILED", duplicate ? "Road slug already exists." : "Road could not be created.", duplicate ? 409 : 400);
  }
});

cityAdminRoutes.patch("/roads/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid road ID.");
  const parsed = await parseJsonBody(context, roadSchema.partial());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [updated] = await database.update(cityRoads).set({
      ...parsed.data,
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(and(eq(cityRoads.id, id.data), isNull(cityRoads.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Road not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.road.updated",
      resource: "city_road",
      resourceId: updated.id,
      metadata: { slug: updated.slug, isActive: updated.isActive },
    });
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "Road could not be updated.", 400);
  }
});

cityAdminRoutes.delete("/roads/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid road ID.");
  try {
    const [deleted] = await getDatabase(context.env).update(cityRoads).set({ isActive: false, deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(cityRoads.id, id.data), isNull(cityRoads.deletedAt))).returning({ id: cityRoads.id });
    if (!deleted) return jsonError(context, "NOT_FOUND", "Road not found.", 404);
    return context.json({ success: true as const, data: deleted });
  } catch {
    return jsonError(context, "DELETE_FAILED", "Road could not be removed.", 400);
  }
});

/* Plots */
cityAdminRoutes.get("/plots", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  const q = context.req.query("q")?.trim().slice(0, 80);
  const status = context.req.query("status")?.trim();
  const districtId = context.req.query("districtId")?.trim();
  try {
    const database = getDatabase(context.env);
    const filters = [isNull(cityPlots.deletedAt)];
    if (q) filters.push(ilike(cityPlots.plotNumber, `%${q}%`));
    if (status && ["AVAILABLE", "RESERVED", "PENDING_APPROVAL", "OCCUPIED", "INACTIVE"].includes(status)) {
      filters.push(eq(cityPlots.status, status as "AVAILABLE" | "RESERVED" | "PENDING_APPROVAL" | "OCCUPIED" | "INACTIVE"));
    }
    if (districtId && uuidSchema.safeParse(districtId).success) {
      filters.push(eq(cityPlots.districtId, districtId));
    }
    const rows = await database.select().from(cityPlots).where(and(...filters)).orderBy(cityPlots.plotNumber).limit(300);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "CITY_UNAVAILABLE", "City plots could not be loaded.", 503);
  }
});

cityAdminRoutes.post("/plots", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const parsed = await parseJsonBody(context, plotSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const area = Math.round(parsed.data.width * parsed.data.depth * 100) / 100;
    const created = await database.transaction(async (tx) => {
      const [plot] = await tx.insert(cityPlots).values({
        ...parsed.data,
        roadId: parsed.data.roadId ?? null,
        area,
        createdBy: adminId,
        updatedBy: adminId,
      }).returning();
      if (plot) {
        await tx.insert(cityPlotHistory).values({
          plotId: plot.id,
          action: "CREATED",
          nextStatus: plot.status,
          notes: `Plot ${plot.plotNumber} created`,
          actorAdminId: adminId,
        });
      }
      return plot;
    });
    if (!created) return jsonError(context, "CREATE_FAILED", "Plot could not be created.", 503);
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "PLOT_EXISTS" : "CREATE_FAILED", duplicate ? "This plot number already exists." : "Plot could not be created.", duplicate ? 409 : 400);
  }
});

cityAdminRoutes.patch("/plots/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid plot ID.");
  const parsed = await parseJsonBody(context, plotSchema.partial());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [existing] = await database.select().from(cityPlots).where(and(eq(cityPlots.id, id.data), isNull(cityPlots.deletedAt))).limit(1);
    if (!existing) return jsonError(context, "NOT_FOUND", "Plot not found.", 404);
    const width = parsed.data.width ?? existing.width;
    const depth = parsed.data.depth ?? existing.depth;
    const [updated] = await database.update(cityPlots).set({
      ...parsed.data,
      area: Math.round(width * depth * 100) / 100,
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(eq(cityPlots.id, id.data)).returning();
    return context.json({ success: true as const, data: updated });
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "PLOT_EXISTS" : "UPDATE_FAILED", duplicate ? "Plot number already exists." : "Plot could not be updated.", duplicate ? 409 : 400);
  }
});

const assignPlotSchema = z.object({
  startupId: uuidSchema,
  templateId: uuidSchema.optional(),
  status: z.enum(["RESERVED", "PENDING_APPROVAL", "OCCUPIED"]).default("OCCUPIED"),
  nameboardText: z.string().trim().max(180).optional(),
  customColor: hexColorSchema.nullable().optional(),
  publishBuilding: z.boolean().default(false),
  notes: z.string().trim().max(500).default(""),
}).strict();

cityAdminRoutes.post("/plots/:id/assign", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid plot ID.");
  const parsed = await parseJsonBody(context, assignPlotSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const result = await database.transaction(async (tx) => {
      const [plot] = await tx.select().from(cityPlots).where(and(eq(cityPlots.id, id.data), isNull(cityPlots.deletedAt))).limit(1);
      if (!plot) return { error: jsonError(context, "NOT_FOUND", "Plot not found.", 404) };
      if (plot.status === "INACTIVE") return { error: jsonError(context, "PLOT_INACTIVE", "Activate this plot before assigning a startup.", 409) };
      if (plot.assignedStartupId && plot.assignedStartupId !== parsed.data.startupId) {
        return { error: jsonError(context, "PLOT_OCCUPIED", "Release the existing startup assignment before reassigning this plot.", 409) };
      }

      const [startup] = await tx.select().from(startups).where(and(eq(startups.id, parsed.data.startupId), isNull(startups.deletedAt))).limit(1);
      if (!startup) return { error: jsonError(context, "STARTUP_NOT_FOUND", "Startup not found.", 404) };

      const [otherPlot] = await tx.select({ id: cityPlots.id, plotNumber: cityPlots.plotNumber }).from(cityPlots).where(and(
        eq(cityPlots.assignedStartupId, startup.id),
        isNull(cityPlots.deletedAt),
      )).limit(1);
      if (otherPlot && otherPlot.id !== plot.id) {
        return { error: jsonError(context, "STARTUP_ALREADY_ASSIGNED", `Startup already occupies plot ${otherPlot.plotNumber}. Release that plot first.`, 409) };
      }

      const [updatedPlot] = await tx.update(cityPlots).set({
        assignedStartupId: startup.id,
        status: parsed.data.status,
        updatedBy: adminId,
        updatedAt: new Date(),
      }).where(eq(cityPlots.id, plot.id)).returning();

      let buildingId: string | null = null;
      if (parsed.data.templateId) {
        const [existingBuilding] = await tx.select().from(cityBuildings).where(and(eq(cityBuildings.plotId, plot.id), isNull(cityBuildings.deletedAt))).limit(1);
        if (existingBuilding) {
          const [updatedBuilding] = await tx.update(cityBuildings).set({
            startupId: startup.id,
            templateId: parsed.data.templateId,
            nameboardText: parsed.data.nameboardText ?? startup.name,
            customColor: parsed.data.customColor ?? existingBuilding.customColor,
            isPublished: parsed.data.publishBuilding,
            updatedBy: adminId,
            updatedAt: new Date(),
          }).where(eq(cityBuildings.id, existingBuilding.id)).returning({ id: cityBuildings.id });
          buildingId = updatedBuilding?.id ?? null;
        } else {
          const [createdBuilding] = await tx.insert(cityBuildings).values({
            plotId: plot.id,
            startupId: startup.id,
            templateId: parsed.data.templateId,
            nameboardText: parsed.data.nameboardText ?? startup.name,
            customColor: parsed.data.customColor ?? null,
            logoMediaId: startup.logoMediaId,
            isPublished: parsed.data.publishBuilding,
            createdBy: adminId,
            updatedBy: adminId,
          }).returning({ id: cityBuildings.id });
          buildingId = createdBuilding?.id ?? null;
        }
      }

      await tx.insert(cityPlotHistory).values({
        plotId: plot.id,
        startupId: startup.id,
        buildingId,
        action: "ASSIGNED",
        previousStatus: plot.status,
        nextStatus: parsed.data.status,
        notes: parsed.data.notes || `Assigned to ${startup.name}`,
        actorAdminId: adminId,
      });

      return { plot: updatedPlot };
    });

    if ("error" in result) return result.error;
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.plot.assigned",
      resource: "city_plot",
      resourceId: id.data,
      metadata: { startupId: parsed.data.startupId, status: parsed.data.status },
    });
    return context.json({ success: true as const, data: result.plot });
  } catch {
    return jsonError(context, "ASSIGN_FAILED", "The plot could not be assigned.", 503);
  }
});

cityAdminRoutes.post("/plots/:id/release", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid plot ID.");
  const parsed = await parseJsonBody(context, z.object({ notes: z.string().trim().max(500).default(""), confirmStartupRelease: z.boolean().default(true) }).strict());
  if ("response" in parsed) return parsed.response;

  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const result = await database.transaction(async (tx) => {
      const [plot] = await tx.select().from(cityPlots).where(and(eq(cityPlots.id, id.data), isNull(cityPlots.deletedAt))).limit(1);
      if (!plot) return { error: jsonError(context, "NOT_FOUND", "Plot not found.", 404) };
      if (plot.assignedStartupId && !parsed.data.confirmStartupRelease) {
        return { error: jsonError(context, "CONFIRMATION_REQUIRED", "Confirm releasing the assigned startup before clearing this plot.", 409) };
      }

      const [updatedPlot] = await tx.update(cityPlots).set({
        assignedStartupId: null,
        status: "AVAILABLE",
        updatedBy: adminId,
        updatedAt: new Date(),
      }).where(eq(cityPlots.id, plot.id)).returning();

      await tx.update(cityBuildings).set({
        startupId: null,
        isPublished: false,
        updatedBy: adminId,
        updatedAt: new Date(),
      }).where(and(eq(cityBuildings.plotId, plot.id), isNull(cityBuildings.deletedAt)));

      await tx.insert(cityPlotHistory).values({
        plotId: plot.id,
        startupId: plot.assignedStartupId,
        action: "RELEASED",
        previousStatus: plot.status,
        nextStatus: "AVAILABLE",
        notes: parsed.data.notes || "Plot released and returned to AVAILABLE status",
        actorAdminId: adminId,
      });

      return { plot: updatedPlot, previousStartupId: plot.assignedStartupId, plotNumber: plot.plotNumber };
    });

    if ("error" in result) return result.error;
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.plot.released",
      resource: "city_plot",
      resourceId: id.data,
    });
    if (result.previousStartupId) {
      const [startup] = await database.select({ name: startups.name, ownerId: startups.ownerId })
        .from(startups).where(eq(startups.id, result.previousStartupId)).limit(1);
      const [owner] = startup
        ? await database.select({ email: startupOwners.email, displayName: startupOwners.displayName })
            .from(startupOwners).where(eq(startupOwners.id, startup.ownerId)).limit(1)
        : [];
      if (startup && owner) {
        const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
        await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "plot_released",
          variables: {
            ownerName: owner.displayName || owner.email,
            startupName: startup.name,
            plotNumber: result.plotNumber,
            reviewNotes: parsed.data.notes || "Plot released by City Manager.",
            dashboardUrl: `${siteOrigin}/startup-hub/portal`,
          },
          adminUserId: adminId,
        }));
      }
    }
    return context.json({ success: true as const, data: result.plot });
  } catch {
    return jsonError(context, "RELEASE_FAILED", "The plot could not be released.", 503);
  }
});

cityAdminRoutes.get("/plots/:id/history", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid plot ID.");
  try {
    const rows = await getDatabase(context.env).select().from(cityPlotHistory)
      .where(eq(cityPlotHistory.plotId, id.data)).orderBy(desc(cityPlotHistory.createdAt)).limit(50);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "HISTORY_UNAVAILABLE", "Plot history is unavailable.", 503);
  }
});

/* Building templates */
cityAdminRoutes.get("/templates", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [rows, media, usedBuildings] = await Promise.all([
      database.select().from(cityBuildingTemplates).where(isNull(cityBuildingTemplates.deletedAt)).orderBy(cityBuildingTemplates.name),
      database.select({ id: mediaAssets.id, publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(eq(mediaAssets.isUploaded, true)),
      database.select({ templateId: cityBuildings.templateId }).from(cityBuildings).where(isNull(cityBuildings.deletedAt)),
    ]);
    const mediaMap = new Map(media.map((item) => [item.id, item.publicUrl]));
    const usageCountMap = new Map<string, number>();
    for (const item of usedBuildings) {
      usageCountMap.set(item.templateId, (usageCountMap.get(item.templateId) ?? 0) + 1);
    }
    return context.json({
      success: true as const,
      data: rows.map((row) => ({
        ...row,
        modelUrl: row.modelMediaId ? mediaMap.get(row.modelMediaId) ?? null : null,
        previewUrl: row.previewMediaId ? mediaMap.get(row.previewMediaId) ?? null : null,
        usageCount: usageCountMap.get(row.id) ?? 0,
      })),
    });
  } catch {
    return jsonError(context, "CITY_UNAVAILABLE", "Building templates could not be loaded.", 503);
  }
});

cityAdminRoutes.post("/templates", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const parsed = await parseJsonBody(context, templateSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [created] = await database.insert(cityBuildingTemplates).values({
      ...parsed.data,
      modelMediaId: parsed.data.modelMediaId ?? null,
      previewMediaId: parsed.data.previewMediaId ?? null,
      createdBy: adminId,
      updatedBy: adminId,
    }).returning();
    if (!created) return jsonError(context, "CREATE_FAILED", "Template could not be created.", 503);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.template.created",
      resource: "city_building_template",
      resourceId: created.id,
      metadata: { key: created.key, name: created.name },
    });
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "TEMPLATE_EXISTS" : "CREATE_FAILED", duplicate ? "Template key already exists." : "Template could not be created.", duplicate ? 409 : 400);
  }
});

cityAdminRoutes.patch("/templates/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid template ID.");
  const parsed = await parseJsonBody(context, templateSchema.partial());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [updated] = await database.update(cityBuildingTemplates).set({
      ...parsed.data,
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(and(eq(cityBuildingTemplates.id, id.data), isNull(cityBuildingTemplates.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Template not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.template.updated",
      resource: "city_building_template",
      resourceId: updated.id,
    });
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "Template could not be updated.", 400);
  }
});

cityAdminRoutes.delete("/templates/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid template ID.");
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [existing] = await database.select().from(cityBuildingTemplates)
      .where(and(eq(cityBuildingTemplates.id, id.data), isNull(cityBuildingTemplates.deletedAt))).limit(1);
    if (!existing) return jsonError(context, "NOT_FOUND", "Template not found.", 404);
    if (existing.isSystem) {
      return jsonError(context, "PROTECTED_TEMPLATE", "System building templates cannot be deleted. You can deactivate or replace their 3D model instead.", 409);
    }

    const [inUse] = await database.select({ value: count() }).from(cityBuildings)
      .where(and(eq(cityBuildings.templateId, existing.id), isNull(cityBuildings.deletedAt)));
    if (Number(inUse?.value ?? 0) > 0) {
      return jsonError(context, "TEMPLATE_IN_USE", "This building template is currently assigned to one or more placed buildings.", 409);
    }

    const [deleted] = await database.update(cityBuildingTemplates).set({
      isActive: false,
      deletedAt: new Date(),
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(eq(cityBuildingTemplates.id, existing.id)).returning({ id: cityBuildingTemplates.id });

    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.template.deleted",
      resource: "city_building_template",
      resourceId: existing.id,
      metadata: { key: existing.key, name: existing.name },
    });
    return context.json({ success: true as const, data: deleted });
  } catch {
    return jsonError(context, "DELETE_FAILED", "Building template could not be deleted.", 503);
  }
});

/* Buildings */
cityAdminRoutes.get("/buildings", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  try {
    const rows = await getDatabase(context.env).select().from(cityBuildings).where(isNull(cityBuildings.deletedAt)).orderBy(desc(cityBuildings.updatedAt)).limit(300);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "CITY_UNAVAILABLE", "City buildings could not be loaded.", 503);
  }
});

cityAdminRoutes.post("/buildings", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const parsed = await parseJsonBody(context, buildingSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [created] = await database.insert(cityBuildings).values({
      ...parsed.data,
      startupId: parsed.data.startupId ?? null,
      customColor: parsed.data.customColor ?? null,
      logoMediaId: parsed.data.logoMediaId ?? null,
      createdBy: adminId,
      updatedBy: adminId,
    }).returning();
    if (!created) return jsonError(context, "CREATE_FAILED", "Building could not be created.", 503);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.building.created",
      resource: "city_building",
      resourceId: created.id,
      metadata: { plotId: created.plotId, isPublished: created.isPublished },
    });
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "PLOT_HAS_BUILDING" : "CREATE_FAILED", duplicate ? "This plot already has an active building." : "Building could not be created.", duplicate ? 409 : 400);
  }
});

cityAdminRoutes.patch("/buildings/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid building ID.");
  const parsed = await parseJsonBody(context, buildingSchema.partial());
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    const [updated] = await database.update(cityBuildings).set({
      ...parsed.data,
      updatedBy: adminId,
      updatedAt: new Date(),
    }).where(and(eq(cityBuildings.id, id.data), isNull(cityBuildings.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "Building not found.", 404);
    await recordAdminAudit(database, {
      adminUserId: adminId,
      event: "city.building.updated",
      resource: "city_building",
      resourceId: updated.id,
      metadata: { isPublished: updated.isPublished },
    });
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "Building could not be updated.", 400);
  }
});

cityAdminRoutes.delete("/buildings/:id", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "Invalid building ID.");
  try {
    const [deleted] = await getDatabase(context.env).update(cityBuildings).set({ isPublished: false, deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(cityBuildings.id, id.data), isNull(cityBuildings.deletedAt))).returning({ id: cityBuildings.id });
    if (!deleted) return jsonError(context, "NOT_FOUND", "Building not found.", 404);
    return context.json({ success: true as const, data: deleted });
  } catch {
    return jsonError(context, "DELETE_FAILED", "Building could not be removed.", 400);
  }
});

/* City Appearance */
cityAdminRoutes.get("/appearance", requireAdmin, auditAdminRequest, requirePermission("city.read"), async (context) => {
  try {
    const [setting] = await getDatabase(context.env).select().from(websiteSettings).where(eq(websiteSettings.key, "city_appearance")).limit(1);
    return context.json({
      success: true as const,
      data: { draft: setting?.draftValue ?? {}, published: setting?.publishedValue ?? {} },
    });
  } catch {
    return jsonError(context, "CITY_UNAVAILABLE", "City appearance settings are unavailable.", 503);
  }
});

cityAdminRoutes.put("/appearance", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  const parsed = await parseJsonBody(context, appearanceSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const adminId = context.get("admin").id;
    await database.insert(websiteSettings).values({
      key: "city_appearance",
      draftValue: parsed.data,
      publishedValue: {},
      updatedBy: adminId,
    }).onConflictDoUpdate({
      target: websiteSettings.key,
      set: { draftValue: parsed.data, updatedBy: adminId, updatedAt: new Date() },
    });
    return context.json({ success: true as const, message: "City appearance draft saved." });
  } catch {
    return jsonError(context, "SAVE_FAILED", "City appearance could not be saved.", 503);
  }
});

cityAdminRoutes.post("/appearance/publish", requireAdmin, auditAdminRequest, requirePermission("city.manage"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [setting] = await database.select().from(websiteSettings).where(eq(websiteSettings.key, "city_appearance")).limit(1);
    if (!setting) return jsonError(context, "DRAFT_REQUIRED", "Save city appearance settings before publishing.", 409);
    await database.update(websiteSettings).set({
      publishedValue: setting.draftValue,
      updatedBy: context.get("admin").id,
      updatedAt: new Date(),
    }).where(eq(websiteSettings.key, "city_appearance"));
    return context.json({ success: true as const, message: "City appearance published." });
  } catch {
    return jsonError(context, "PUBLISH_FAILED", "City appearance could not be published.", 503);
  }
});
