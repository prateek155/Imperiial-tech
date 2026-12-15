import { and, desc, eq, gt, isNull, like } from "drizzle-orm";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import {
  cityBuildings,
  cityBuildingTemplates,
  cityDistricts,
  cityPlotHistory,
  cityPlots,
  cityRoads,
  mediaAssets,
  startupOwnerSessions,
  startupOwners,
  startups,
  websiteSettings,
  type Database,
} from "@imperiial/database";
import { STARTUP_INDUSTRIES } from "@imperiial/types";
import type { ApiEnv, Bindings } from "../env";
import { createSessionToken, getDatabase, hashSessionToken, SESSION_MAX_AGE_SECONDS } from "../lib/admin-access";
import { dispatchEmailBackground, sendAdminNotificationEmail, sendTemplatedEmail } from "../lib/email/email-service";
import type { EmailProviderAdapter } from "../lib/email/resend-provider";
import { verifyFirebaseIdToken, type FirebaseIdentity } from "../lib/firebase-token";
import { hexColorSchema, httpsUrlSchema, isHttpsRequest, jsonError, nullableUuid, parseJsonBody, sessionCookieOptions, slugSchema, uuidSchema } from "../lib/http";
import { fileExtensionForMime, RASTER_IMAGE_MIME_TYPES, verifyMediaSignature } from "../lib/media-validation";
import { createR2PresignedUrl, getPublicMediaUrl, getR2Config } from "../lib/r2";
import { checkAuthRateLimit, type RateLimitStore } from "../lib/rate-limit";

const OWNER_COOKIE = "imperiial_owner_session";
const SECURE_OWNER_COOKIE = "__Host-imperiial_owner_session";
const MAX_OWNER_IMAGE_BYTES = 5 * 1024 * 1024;

function ownerCookieName(context: Context<ApiEnv>): string {
  return isHttpsRequest(context) ? SECURE_OWNER_COOKIE : OWNER_COOKIE;
}

function setOwnerSessionCookie(context: Context<ApiEnv>, token: string): void {
  setCookie(context, ownerCookieName(context), token, sessionCookieOptions(context, SESSION_MAX_AGE_SECONDS));
}

function clearOwnerSessionCookie(context: Context<ApiEnv>): void {
  setCookie(context, ownerCookieName(context), "", sessionCookieOptions(context, 0));
}

export const ownerStartupSchema = z.object({
  name: z.string().trim().min(2).max(180),
  slug: slugSchema,
  tagline: z.string().trim().min(5).max(280),
  description: z.string().trim().max(20000).default(""),
  industry: z.enum(STARTUP_INDUSTRIES),
  foundedYear: z.number().int().min(1900).max(2100).nullable().optional(),
  founderInfo: z.string().trim().max(5000).default(""),
  teamInfo: z.string().trim().max(5000).default(""),
  productsServices: z.array(z.string().trim().min(1).max(160)).max(25).default([]),
  websiteUrl: httpsUrlSchema.nullable().optional(),
  socialLinks: z.array(z.object({ label: z.string().trim().min(1).max(60), href: httpsUrlSchema }).strict()).max(10).default([]),
  contactEmail: z.string().trim().email().max(320).or(z.literal("")).default(""),
  logoMediaId: nullableUuid,
  coverMediaId: nullableUuid,
  requestedDistrictSlug: z.string().trim().max(120).nullable().optional(),
  requestedPlotId: nullableUuid,
  requestedPlotNotes: z.string().trim().max(1500).default(""),
}).strict();

export const ownerPlotRequestSchema = z.object({
  plotId: uuidSchema,
  templateId: nullableUuid,
  notes: z.string().trim().max(1500).default(""),
}).strict();

function extractRequestedTemplateId(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const match = notes.match(/\[Building Template:[^|\]]+\|\s*([0-9a-f-]{36})\]/i);
  return match?.[1] ?? null;
}

export const ownerBuildingSchema = z.object({
  nameboardText: z.string().trim().min(1).max(180),
  customColor: hexColorSchema.nullable().optional(),
  logoMediaId: nullableUuid,
  customConfig: z.record(z.string(), z.unknown()).default({}),
}).strict();

export const ownerMediaUploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(RASTER_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_OWNER_IMAGE_BYTES, "Owner images must be 5 MB or smaller."),
  purpose: z.enum(["logo", "cover", "building_logo"]).default("logo"),
}).strict();

export type OwnerPortalDeps = {
  verifyToken?: ((token: string, projectId: string) => Promise<FirebaseIdentity>) | undefined;
  getDb?: ((bindings: Bindings) => Database) | undefined;
  rateLimitStore?: RateLimitStore | undefined;
  fetchFn?: typeof fetch | undefined;
  emailProvider?: EmailProviderAdapter | undefined;
};

async function validateOwnedMediaIds(
  database: Database,
  ownerId: string,
  mediaIds: Array<string | null | undefined>,
): Promise<boolean> {
  const uniqueIds = [...new Set(mediaIds.filter((id): id is string => Boolean(id)))];
  if (!uniqueIds.length) return true;
  const prefix = `owners/${ownerId}/`;
  for (const mediaId of uniqueIds) {
    const [asset] = await database.select({
      id: mediaAssets.id,
      objectKey: mediaAssets.objectKey,
      isUploaded: mediaAssets.isUploaded,
    }).from(mediaAssets).where(and(
      eq(mediaAssets.id, mediaId),
      eq(mediaAssets.isUploaded, true),
      isNull(mediaAssets.deletedAt),
    )).limit(1);
    if (!asset || !asset.objectKey.startsWith(prefix)) {
      return false;
    }
  }
  return true;
}

export function createOwnerPortalRoutes(deps: OwnerPortalDeps = {}) {
  const routes = new Hono<ApiEnv>();
  const verifyToken = deps.verifyToken ?? verifyFirebaseIdToken;
  const resolveDb = deps.getDb ?? getDatabase;
  const fetchImpl = deps.fetchFn ?? fetch;

  const requireOwner: MiddlewareHandler<ApiEnv> = async (context, next) => {
    const token = getCookie(context, ownerCookieName(context));
    if (!token || token.length > 256) {
      return jsonError(context, "UNAUTHORIZED", "Sign in to your Startup Owner account.", 401);
    }
    try {
      const database = resolveDb(context.env ?? {});
      const tokenHash = await hashSessionToken(token);
      const [row] = await database.select({
        sessionId: startupOwnerSessions.id,
        expiresAt: startupOwnerSessions.expiresAt,
        ownerId: startupOwners.id,
        email: startupOwners.email,
        displayName: startupOwners.displayName,
        companyRole: startupOwners.companyRole,
      }).from(startupOwnerSessions)
        .innerJoin(startupOwners, eq(startupOwners.id, startupOwnerSessions.ownerId))
        .where(and(
          eq(startupOwnerSessions.tokenHash, tokenHash),
          isNull(startupOwnerSessions.revokedAt),
          gt(startupOwnerSessions.expiresAt, new Date()),
          eq(startupOwners.status, "ACTIVE"),
        ))
        .limit(1);

      if (!row || row.expiresAt.getTime() <= Date.now()) {
        return jsonError(context, "UNAUTHORIZED", "Your Startup Owner session has expired.", 401);
      }

      await database.update(startupOwnerSessions)
        .set({ lastSeenAt: new Date() })
        .where(eq(startupOwnerSessions.id, row.sessionId));

      context.set("owner", {
        id: row.ownerId,
        email: row.email,
        displayName: row.displayName,
        companyRole: row.companyRole,
      });
      context.set("ownerSessionId", row.sessionId);
      await next();
    } catch {
      return jsonError(context, "AUTH_UNAVAILABLE", "Startup Owner authentication is unavailable.", 503);
    }
  };

  routes.post("/auth/session", async (context) => {
    context.header("Cache-Control", "no-store");
    const projectId = context.env?.FIREBASE_PROJECT_ID;
    if (!projectId || !context.env?.DATABASE_URL) {
      return jsonError(context, "AUTH_UNAVAILABLE", "Owner authentication is not configured.", 503);
    }

    const parsed = await parseJsonBody(context, z.object({
      idToken: z.string().min(10).max(8192),
      displayName: z.string().trim().max(160).optional(),
      companyRole: z.string().trim().max(120).optional(),
      createIfMissing: z.boolean().default(true),
    }).strict());
    if ("response" in parsed) return parsed.response;

    const ip = (context.req.header("cf-connecting-ip") ?? context.req.header("x-forwarded-for")?.split(",")[0]?.trim()) || "unknown";
    const rate = await checkAuthRateLimit(context.env, {
      scope: parsed.data.createIfMissing ? "owner-register" : "owner-login",
      ip,
      limit: parsed.data.createIfMissing ? 5 : 10,
      windowSeconds: 900,
      storeOverride: deps.rateLimitStore,
    });
    if (!rate.allowed) {
      context.header("Retry-After", String(rate.retryAfterSeconds));
      return jsonError(context, "RATE_LIMITED", "Too many authentication attempts. Try again later.", 429);
    }

    let identity: FirebaseIdentity;
    try {
      identity = await verifyToken(parsed.data.idToken, projectId);
    } catch {
      return jsonError(context, "INVALID_CREDENTIALS", "Invalid Firebase credentials.", 401);
    }

    if (!identity.emailVerified) {
      return jsonError(context, "EMAIL_NOT_VERIFIED", "Verify your email address before signing in to the Startup Portal.", 403);
    }

    try {
      const database = resolveDb(context.env);
      let [owner] = await database.select().from(startupOwners)
        .where(eq(startupOwners.firebaseUid, identity.uid)).limit(1);

      let isNewOwner = false;
      if (!owner) {
        if (!parsed.data.createIfMissing) {
          return jsonError(context, "OWNER_NOT_FOUND", "No Startup Owner account exists for this login.", 404);
        }

        const [sysSetting] = await database.select({ publishedValue: websiteSettings.publishedValue })
          .from(websiteSettings).where(eq(websiteSettings.key, "system")).limit(1);
        if (sysSetting?.publishedValue?.allowOwnerRegistrations === false) {
          return jsonError(context, "REGISTRATION_DISABLED", "New Startup Owner registrations are currently disabled.", 403);
        }

        const [created] = await database.insert(startupOwners).values({
          firebaseUid: identity.uid,
          email: identity.email,
          displayName: parsed.data.displayName || identity.displayName || null,
          companyRole: parsed.data.companyRole || "Founder",
          status: "ACTIVE",
          lastLoginAt: new Date(),
        }).returning();
        owner = created;
        isNewOwner = true;
      } else if (owner.status !== "ACTIVE") {
        return jsonError(context, "OWNER_SUSPENDED", "This Startup Owner account is suspended.", 403);
      } else {
        await database.update(startupOwners).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(startupOwners.id, owner.id));
      }

      if (!owner) return jsonError(context, "AUTH_FAILED", "Could not initialize owner session.", 503);
      const token = createSessionToken();
      const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
      await database.insert(startupOwnerSessions).values({
        ownerId: owner.id,
        tokenHash: await hashSessionToken(token),
        expiresAt,
      });
      setOwnerSessionCookie(context, token);

      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      const ownerDisplay = owner.displayName || owner.email;
      const emailDeps = { provider: deps.emailProvider };
      if (isNewOwner) {
        await dispatchEmailBackground(context, Promise.all([
          sendTemplatedEmail(database, context.env ?? {}, {
            to: owner.email,
            templateKey: "welcome",
            variables: {
              ownerName: ownerDisplay,
              dashboardUrl: `${siteOrigin}/startup-hub/portal`,
            },
            idempotencyKey: `owner:welcome:${owner.id}`,
          }, emailDeps),
          sendAdminNotificationEmail(database, context.env ?? {}, {
            templateKey: "admin_new_owner",
            variables: {
              ownerName: ownerDisplay,
              ownerEmail: owner.email,
              dashboardUrl: `${siteOrigin}/admin/hub/owners`,
            },
            idempotencyKey: `admin:new-owner:${owner.id}`,
          }, emailDeps),
        ]));
      } else {
        await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "security_alert",
          variables: {
            ownerName: ownerDisplay,
            securityAction: "New verified Startup Owner Portal sign-in",
            timestampUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
            dashboardUrl: `${siteOrigin}/startup-hub/portal`,
          },
        }, emailDeps));
      }
      return context.json({
        success: true as const,
        data: { id: owner.id, email: owner.email, displayName: owner.displayName, companyRole: owner.companyRole },
      });
    } catch {
      return jsonError(context, "AUTH_UNAVAILABLE", "Owner authentication is temporarily unavailable.", 503);
    }
  });

  routes.get("/auth/me", requireOwner, (context) => {
    context.header("Cache-Control", "no-store");
    return context.json({ success: true as const, data: context.get("owner") });
  });

  routes.post("/auth/logout", requireOwner, async (context) => {
    context.header("Cache-Control", "no-store");
    await resolveDb(context.env).update(startupOwnerSessions)
      .set({ revokedAt: new Date() })
      .where(eq(startupOwnerSessions.id, context.get("ownerSessionId")));
    clearOwnerSessionCookie(context);
    return context.json({ success: true as const, message: "Signed out." });
  });

  routes.get("/media", requireOwner, async (context) => {
    try {
      const owner = context.get("owner");
      const rows = await resolveDb(context.env).select().from(mediaAssets).where(and(
        like(mediaAssets.objectKey, `owners/${owner.id}/%`),
        isNull(mediaAssets.deletedAt),
      )).orderBy(desc(mediaAssets.createdAt)).limit(50);
      return context.json({ success: true as const, data: rows });
    } catch {
      return jsonError(context, "MEDIA_UNAVAILABLE", "Owner media assets could not be loaded.", 503);
    }
  });

  routes.post("/media/upload", requireOwner, async (context) => {
    const parsed = await parseJsonBody(context, ownerMediaUploadSchema);
    if ("response" in parsed) return parsed.response;
    const config = getR2Config(context.env ?? {});
    if (!config) {
      return jsonError(context, "R2_NOT_CONFIGURED", "Media storage is not configured yet. Ask an administrator to configure Cloudflare R2.", 503);
    }
    const extension = fileExtensionForMime(parsed.data.mimeType);
    if (!extension) {
      return jsonError(context, "UNSUPPORTED_MEDIA_TYPE", "Only JPEG, PNG, GIF, WebP, and AVIF images are supported.", 415);
    }

    const owner = context.get("owner");
    const id = crypto.randomUUID();
    const objectKey = `owners/${owner.id}/${id}.${extension}`;
    try {
      const uploadUrl = await createR2PresignedUrl(config, objectKey, "PUT", parsed.data.mimeType, 600);
      const publicUrl = getPublicMediaUrl(config, objectKey);
      const [asset] = await resolveDb(context.env).insert(mediaAssets).values({
        id,
        objectKey,
        originalFilename: parsed.data.filename,
        label: `${parsed.data.purpose}: ${parsed.data.filename}`.slice(0, 255),
        category: "startup",
        mimeType: parsed.data.mimeType,
        sizeBytes: String(parsed.data.sizeBytes),
        publicUrl,
      }).returning();
      return context.json({ success: true as const, data: { asset, uploadUrl, expiresIn: 600 } }, 201);
    } catch {
      return jsonError(context, "UPLOAD_PREPARATION_FAILED", "Secure upload preparation failed.", 503);
    }
  });

  routes.post("/media/:id/complete", requireOwner, async (context) => {
    const id = uuidSchema.safeParse(context.req.param("id"));
    if (!id.success) return jsonError(context, "INVALID_ID", "Invalid media identifier.");
    const config = getR2Config(context.env ?? {});
    if (!config) {
      return jsonError(context, "R2_NOT_CONFIGURED", "Media storage is not configured yet.", 503);
    }
    try {
      const database = resolveDb(context.env);
      const owner = context.get("owner");
      const [asset] = await database.select().from(mediaAssets)
        .where(and(eq(mediaAssets.id, id.data), isNull(mediaAssets.deletedAt))).limit(1);
      if (!asset) return jsonError(context, "NOT_FOUND", "Media asset not found.", 404);
      if (!asset.objectKey.startsWith(`owners/${owner.id}/`)) {
        return jsonError(context, "FORBIDDEN", "You can only verify media uploaded by your own account.", 403);
      }

      const fileUrl = await createR2PresignedUrl(config, asset.objectKey, "GET", undefined, 60);
      const response = await fetchImpl(fileUrl, { headers: { Range: "bytes=0-31" } });
      if (response.status !== 206) {
        await response.body?.cancel();
        return jsonError(context, "UPLOAD_NOT_FOUND", "The uploaded image could not be verified in storage.", 400);
      }
      const objectType = response.headers.get("content-type")?.split(";")[0]?.trim();
      const totalSize = Number(/^bytes \d+-\d+\/(\d+)$/.exec(response.headers.get("content-range") ?? "")?.[1] ?? 0);
      if (!totalSize || totalSize > MAX_OWNER_IMAGE_BYTES || totalSize !== Number(asset.sizeBytes)) {
        await response.body?.cancel();
        return jsonError(context, "FILE_TOO_LARGE", "Images must be 5 MB or smaller and match the declared size.", 413);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > 32 || objectType !== asset.mimeType || !verifyMediaSignature(asset.mimeType, bytes)) {
        return jsonError(context, "INVALID_IMAGE", "The uploaded file failed image signature verification.", 415);
      }

      const [updated] = await database.update(mediaAssets).set({
        isUploaded: true,
        uploadedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(mediaAssets.id, asset.id)).returning();
      return context.json({ success: true as const, data: updated });
    } catch {
      return jsonError(context, "UPLOAD_VERIFY_FAILED", "Image verification failed.", 503);
    }
  });

  routes.get("/startup", requireOwner, async (context) => {
    try {
      const database = resolveDb(context.env);
      const owner = context.get("owner");
      const [startup] = await database.select().from(startups)
        .where(and(eq(startups.ownerId, owner.id), isNull(startups.deletedAt))).limit(1);
      if (!startup) {
        return context.json({ success: true as const, data: null });
      }

      const [plot] = await database.select().from(cityPlots)
        .where(and(eq(cityPlots.assignedStartupId, startup.id), isNull(cityPlots.deletedAt))).limit(1);
      const [building] = plot
        ? await database.select().from(cityBuildings).where(and(eq(cityBuildings.plotId, plot.id), isNull(cityBuildings.deletedAt))).limit(1)
        : [];
      const [district] = plot
        ? await database.select({ id: cityDistricts.id, name: cityDistricts.name, slug: cityDistricts.slug }).from(cityDistricts).where(eq(cityDistricts.id, plot.districtId)).limit(1)
        : [];
      const [road] = plot?.roadId
        ? await database.select({ id: cityRoads.id, displayName: cityRoads.displayName }).from(cityRoads).where(eq(cityRoads.id, plot.roadId)).limit(1)
        : [];
      const [template] = building
        ? await database.select({
            id: cityBuildingTemplates.id,
            name: cityBuildingTemplates.name,
            key: cityBuildingTemplates.key,
            width: cityBuildingTemplates.width,
            depth: cityBuildingTemplates.depth,
            height: cityBuildingTemplates.height,
            floors: cityBuildingTemplates.floors,
            defaultColor: cityBuildingTemplates.defaultColor,
            modelMediaId: cityBuildingTemplates.modelMediaId,
          }).from(cityBuildingTemplates).where(eq(cityBuildingTemplates.id, building.templateId)).limit(1)
        : [];
      const [templateModelAsset] = template?.modelMediaId
        ? await database.select({ publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(eq(mediaAssets.id, template.modelMediaId)).limit(1)
        : [];
      const requestedTemplateId = extractRequestedTemplateId(startup.requestedPlotNotes);
      const [requestedTemplate] = requestedTemplateId
        ? await database.select({
            id: cityBuildingTemplates.id,
            name: cityBuildingTemplates.name,
            key: cityBuildingTemplates.key,
            category: cityBuildingTemplates.category,
          }).from(cityBuildingTemplates).where(eq(cityBuildingTemplates.id, requestedTemplateId)).limit(1)
        : [];

      const [logoAsset] = startup.logoMediaId
        ? await database.select({ publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(eq(mediaAssets.id, startup.logoMediaId)).limit(1)
        : [];
      const [coverAsset] = startup.coverMediaId
        ? await database.select({ publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(eq(mediaAssets.id, startup.coverMediaId)).limit(1)
        : [];

      return context.json({
        success: true as const,
        data: {
          startup: {
            ...startup,
            requestedTemplateId,
            logoUrl: logoAsset?.publicUrl ?? null,
            coverUrl: coverAsset?.publicUrl ?? null,
          },
          plot: plot ?? null,
          district: district ?? null,
          road: road ?? null,
          building: building ?? null,
          template: template ? { ...template, modelUrl: templateModelAsset?.publicUrl ?? null } : null,
          requestedTemplate: requestedTemplate ?? null,
        },
      });
    } catch {
      return jsonError(context, "PORTAL_UNAVAILABLE", "Startup profile could not be loaded.", 503);
    }
  });

  routes.post("/startup", requireOwner, async (context) => {
    const parsed = await parseJsonBody(context, ownerStartupSchema);
    if ("response" in parsed) return parsed.response;
    try {
      const database = resolveDb(context.env);
      const owner = context.get("owner");
      const [existing] = await database.select({ id: startups.id }).from(startups)
        .where(and(eq(startups.ownerId, owner.id), isNull(startups.deletedAt))).limit(1);
      if (existing) {
        return jsonError(context, "STARTUP_EXISTS", "This owner account already has an application. Update the existing submission.", 409);
      }

      const mediaValid = await validateOwnedMediaIds(database, owner.id, [parsed.data.logoMediaId, parsed.data.coverMediaId]);
      if (!mediaValid) {
        return jsonError(context, "FORBIDDEN_MEDIA", "Selected images must be verified uploads owned by your account.", 403);
      }

      const { requestedPlotId, ...startupFields } = parsed.data;
      const outcome = await database.transaction(async (tx) => {
        const [created] = await tx.insert(startups).values({
          ...startupFields,
          ownerId: owner.id,
          foundedYear: startupFields.foundedYear ?? null,
          websiteUrl: startupFields.websiteUrl ?? null,
          logoMediaId: startupFields.logoMediaId ?? null,
          coverMediaId: startupFields.coverMediaId ?? null,
          requestedDistrictSlug: startupFields.requestedDistrictSlug ?? null,
          applicationStatus: "PENDING",
          verified: false,
          isPublished: false,
        }).returning();

        if (!created) return { error: jsonError(context, "SUBMIT_FAILED", "Startup application could not be saved.", 503) };

        if (requestedPlotId) {
          const [plot] = await tx.select().from(cityPlots)
            .where(and(eq(cityPlots.id, requestedPlotId), isNull(cityPlots.deletedAt))).limit(1);
          if (!plot || plot.status !== "AVAILABLE" || plot.assignedStartupId) {
            throw new Error("PLOT_UNAVAILABLE");
          }
          await tx.update(cityPlots).set({
            status: "PENDING_APPROVAL",
            assignedStartupId: created.id,
            updatedAt: new Date(),
          }).where(eq(cityPlots.id, plot.id));

          await tx.insert(cityPlotHistory).values({
            plotId: plot.id,
            startupId: created.id,
            action: "PLOT_REQUESTED",
            previousStatus: "AVAILABLE",
            nextStatus: "PENDING_APPROVAL",
            notes: startupFields.requestedPlotNotes || `Plot ${plot.plotNumber} requested by owner`,
            actorOwnerId: owner.id,
          });
        }

        return { created };
      });

      if ("error" in outcome) return outcome.error;
      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      const emailDeps = { provider: deps.emailProvider };
      const ownerDisplay = owner.displayName || owner.email;
      await dispatchEmailBackground(context, Promise.all([
        sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "startup_application_received",
          variables: {
            ownerName: ownerDisplay,
            startupName: outcome.created.name,
            applicationStatus: outcome.created.applicationStatus,
            dashboardUrl: `${siteOrigin}/startup-hub/portal`,
          },
          idempotencyKey: `startup:received:${outcome.created.id}`,
        }, emailDeps),
        sendAdminNotificationEmail(database, context.env ?? {}, {
          templateKey: "admin_new_application",
          variables: {
            startupName: outcome.created.name,
            applicationStatus: outcome.created.applicationStatus,
            dashboardUrl: `${siteOrigin}/admin/hub/applications`,
          },
          idempotencyKey: `admin:app:${outcome.created.id}`,
        }, emailDeps),
      ]));
      return context.json({ success: true as const, data: outcome.created }, 201);
    } catch (error) {
      if (error instanceof Error && error.message === "PLOT_UNAVAILABLE") {
        return jsonError(context, "PLOT_UNAVAILABLE", "The selected plot is no longer available. Choose another AVAILABLE plot.", 409);
      }
      const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
      return jsonError(context, duplicate ? "SLUG_EXISTS" : "SUBMIT_FAILED", duplicate ? "This startup slug is already registered." : "Startup application could not be submitted.", duplicate ? 409 : 400);
    }
  });

  routes.patch("/startup", requireOwner, async (context) => {
    const parsed = await parseJsonBody(context, ownerStartupSchema.partial());
    if ("response" in parsed) return parsed.response;
    try {
      const database = resolveDb(context.env);
      const owner = context.get("owner");
      const [existing] = await database.select().from(startups)
        .where(and(eq(startups.ownerId, owner.id), isNull(startups.deletedAt))).limit(1);
      if (!existing) return jsonError(context, "NOT_FOUND", "Submit a startup application first.", 404);
      if (existing.applicationStatus === "SUSPENDED") {
        return jsonError(context, "STARTUP_SUSPENDED", "Suspended startup profiles cannot be edited until reviewed by an administrator.", 403);
      }

      const mediaValid = await validateOwnedMediaIds(database, owner.id, [parsed.data.logoMediaId, parsed.data.coverMediaId]);
      if (!mediaValid) {
        return jsonError(context, "FORBIDDEN_MEDIA", "Selected images must be verified uploads owned by your account.", 403);
      }

      const { requestedPlotId: _ignoredPlotId, ...changes } = parsed.data;
      void _ignoredPlotId;
      // Require admin review before edits to an approved/published startup go live publicly.
      const nextStatus = existing.applicationStatus === "INFO_REQUESTED" || existing.applicationStatus === "APPROVED"
        ? "PENDING"
        : existing.applicationStatus;
      const [updated] = await database.update(startups).set({
        ...changes,
        applicationStatus: nextStatus,
        isPublished: false,
        updatedAt: new Date(),
      }).where(and(eq(startups.id, existing.id), eq(startups.ownerId, owner.id))).returning();
      if (updated && nextStatus === "PENDING") {
        const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
        const emailDeps = { provider: deps.emailProvider };
        await dispatchEmailBackground(context, Promise.all([
          sendTemplatedEmail(database, context.env ?? {}, {
            to: owner.email,
            templateKey: "startup_under_review",
            variables: {
              ownerName: owner.displayName || owner.email,
              startupName: updated.name,
              applicationStatus: updated.applicationStatus,
              dashboardUrl: `${siteOrigin}/startup-hub/portal`,
            },
          }, emailDeps),
          sendAdminNotificationEmail(database, context.env ?? {}, {
            templateKey: "admin_new_application",
            variables: {
              startupName: updated.name,
              applicationStatus: updated.applicationStatus,
              dashboardUrl: `${siteOrigin}/admin/hub/applications`,
            },
          }, emailDeps),
        ]));
      }
      return context.json({ success: true as const, data: updated });
    } catch (error) {
      const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
      return jsonError(context, duplicate ? "SLUG_EXISTS" : "UPDATE_FAILED", duplicate ? "This startup slug is already taken." : "Startup profile could not be updated.", duplicate ? 409 : 400);
    }
  });

  routes.post("/startup/plot-request", requireOwner, async (context) => {
    const parsed = await parseJsonBody(context, ownerPlotRequestSchema);
    if ("response" in parsed) return parsed.response;
    try {
      const database = resolveDb(context.env);
      const owner = context.get("owner");
      const result = await database.transaction(async (tx) => {
        const [startup] = await tx.select().from(startups)
          .where(and(eq(startups.ownerId, owner.id), isNull(startups.deletedAt))).limit(1);
        if (!startup) return { error: jsonError(context, "NOT_FOUND", "Create your startup profile before requesting a plot.", 404) };
        if (startup.applicationStatus === "SUSPENDED") {
          return { error: jsonError(context, "STARTUP_SUSPENDED", "Suspended startups cannot request plots.", 403) };
        }

        const [currentPlot] = await tx.select().from(cityPlots)
          .where(and(eq(cityPlots.assignedStartupId, startup.id), isNull(cityPlots.deletedAt))).limit(1);
        if (currentPlot) {
          return { error: jsonError(context, "PLOT_ALREADY_REQUESTED", `Your startup already has plot ${currentPlot.plotNumber} (${currentPlot.status}).`, 409) };
        }

        const [plot] = await tx.select().from(cityPlots)
          .where(and(eq(cityPlots.id, parsed.data.plotId), isNull(cityPlots.deletedAt))).limit(1);
        if (!plot || plot.status !== "AVAILABLE" || plot.assignedStartupId) {
          return { error: jsonError(context, "PLOT_UNAVAILABLE", "This plot is no longer available. Choose another AVAILABLE plot.", 409) };
        }

        const [district] = await tx.select({ slug: cityDistricts.slug }).from(cityDistricts)
          .where(eq(cityDistricts.id, plot.districtId)).limit(1);

        const [selectedTemplate] = parsed.data.templateId
          ? await tx.select({ id: cityBuildingTemplates.id, name: cityBuildingTemplates.name })
              .from(cityBuildingTemplates)
              .where(and(
                eq(cityBuildingTemplates.id, parsed.data.templateId),
                eq(cityBuildingTemplates.isActive, true),
                isNull(cityBuildingTemplates.deletedAt),
              ))
              .limit(1)
          : [];
        if (parsed.data.templateId && !selectedTemplate) {
          return { error: jsonError(context, "TEMPLATE_UNAVAILABLE", "The selected building model is unavailable. Choose another listed building.", 409) };
        }

        const templateTag = selectedTemplate ? `[Building Template: ${selectedTemplate.name} | ${selectedTemplate.id}]` : "";
        const formattedNotes = [templateTag, parsed.data.notes || `Requested plot ${plot.plotNumber}`].filter(Boolean).join(" ").slice(0, 1500);

        const [updatedPlot] = await tx.update(cityPlots).set({
          status: "PENDING_APPROVAL",
          assignedStartupId: startup.id,
          updatedAt: new Date(),
        }).where(eq(cityPlots.id, plot.id)).returning();

        await tx.update(startups).set({
          requestedDistrictSlug: district?.slug ?? startup.requestedDistrictSlug,
          requestedPlotNotes: formattedNotes,
          updatedAt: new Date(),
        }).where(eq(startups.id, startup.id));

        await tx.insert(cityPlotHistory).values({
          plotId: plot.id,
          startupId: startup.id,
          action: "PLOT_REQUESTED",
          previousStatus: "AVAILABLE",
          nextStatus: "PENDING_APPROVAL",
          notes: formattedNotes,
          actorOwnerId: owner.id,
        });

        return { plot: updatedPlot, startupName: startup.name, districtName: district?.slug ?? "City District" };
      });

      if ("error" in result) return result.error;
      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      if (result.plot) {
        await dispatchEmailBackground(context, sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "plot_requested",
          variables: {
            ownerName: owner.displayName || owner.email,
            startupName: result.startupName,
            plotNumber: result.plot.plotNumber,
            districtName: result.districtName,
            dashboardUrl: `${siteOrigin}/startup-hub/portal`,
          },
          idempotencyKey: `plot:req:${result.plot.id}:${owner.id}`,
        }, { provider: deps.emailProvider }));
      }
      return context.json({ success: true as const, data: result.plot, message: "Plot request submitted for administrator approval." });
    } catch {
      return jsonError(context, "PLOT_REQUEST_FAILED", "Plot request could not be completed.", 503);
    }
  });

  routes.patch("/startup/building", requireOwner, async (context) => {
    const parsed = await parseJsonBody(context, ownerBuildingSchema);
    if ("response" in parsed) return parsed.response;
    try {
      const database = resolveDb(context.env);
      const owner = context.get("owner");
      const [startup] = await database.select({ id: startups.id, name: startups.name, applicationStatus: startups.applicationStatus })
        .from(startups).where(and(eq(startups.ownerId, owner.id), isNull(startups.deletedAt))).limit(1);
      if (!startup) return jsonError(context, "NOT_FOUND", "No startup record found for this owner.", 404);
      if (startup.applicationStatus !== "APPROVED") {
        return jsonError(context, "APPROVAL_REQUIRED", "Building customization unlocks once an administrator approves your startup.", 403);
      }

      const [building] = await database.select().from(cityBuildings)
        .where(and(eq(cityBuildings.startupId, startup.id), isNull(cityBuildings.deletedAt))).limit(1);
      if (!building) {
        return jsonError(context, "NO_BUILDING_ASSIGNED", "An administrator must assign a plot and building template first.", 409);
      }

      const mediaValid = await validateOwnedMediaIds(database, owner.id, [parsed.data.logoMediaId]);
      if (!mediaValid) {
        return jsonError(context, "FORBIDDEN_MEDIA", "The selected building logo must belong to your owner media library.", 403);
      }

      const existingConfig = (building.customConfig ?? {}) as Record<string, unknown>;
      const pendingConfig: Record<string, unknown> = {
        ...existingConfig,
        reviewStatus: "PENDING_REVIEW",
        pendingReview: {
          nameboardText: parsed.data.nameboardText,
          customColor: parsed.data.customColor ?? null,
          logoMediaId: parsed.data.logoMediaId ?? null,
          customConfig: parsed.data.customConfig,
          submittedAt: new Date().toISOString(),
        },
      };

      const [updated] = await database.update(cityBuildings).set({
        customConfig: pendingConfig,
        updatedAt: new Date(),
      }).where(and(eq(cityBuildings.id, building.id), eq(cityBuildings.startupId, startup.id))).returning();

      const siteOrigin = (context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
      const emailDeps = { provider: deps.emailProvider };
      await dispatchEmailBackground(context, Promise.all([
        sendTemplatedEmail(database, context.env ?? {}, {
          to: owner.email,
          templateKey: "building_submitted",
          variables: {
            ownerName: owner.displayName || owner.email,
            startupName: startup.name,
            buildingName: parsed.data.nameboardText,
            dashboardUrl: `${siteOrigin}/startup-hub/portal`,
          },
        }, emailDeps),
        sendAdminNotificationEmail(database, context.env ?? {}, {
          templateKey: "admin_building_submitted",
          variables: {
            startupName: startup.name,
            buildingName: parsed.data.nameboardText,
            dashboardUrl: `${siteOrigin}/admin/hub/startups`,
          },
        }, emailDeps),
      ]));

      return context.json({
        success: true as const,
        data: updated,
        message: "Building customization saved as pending administrator review.",
      });
    } catch {
      return jsonError(context, "UPDATE_FAILED", "Building customization could not be saved.", 400);
    }
  });

  return routes;
}

export const ownerPortalRoutes = createOwnerPortalRoutes();
