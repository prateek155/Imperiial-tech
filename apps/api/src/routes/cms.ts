import { and, count, desc, eq, gt, ilike, inArray, isNull, notLike, or } from "drizzle-orm";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { z } from "zod";
import {
  blogCategories,
  blogPostTags,
  blogPosts,
  blogTags,
  adminUsers,
  cityBuildingTemplates,
  cityBuildings,
  cityDistricts,
  contactSubmissions,
  mediaAssets,
  navigationItems,
  navigationMenus,
  portfolioProjects,
  products,
  seoMetadata,
  services,
  startups,
  websitePages,
  websiteSettings,
} from "@imperiial/database";
import type { AdminPermissionKey } from "@imperiial/types";
import type { ApiEnv } from "../env";
import { auditAdminRequest, getDatabase, requireAdmin, requirePermission } from "../lib/admin-access";
import { dispatchEmailBackground, getEmailSettings, sendTemplatedEmail } from "../lib/email/email-service";
import { validateEmailAddress } from "../lib/email/email-validation";
import { isRequestOriginAllowed } from "../lib/http";
import { fileExtensionForMime, verifyMediaSignature } from "../lib/media-validation";
import { createR2PresignedUrl, getPublicMediaUrl, getR2Config } from "../lib/r2";

export const cmsRoutes = new Hono<ApiEnv>();
export const publicCmsRoutes = new Hono<ApiEnv>();

const uuidSchema = z.string().uuid();
const slugSchema = z.string().trim().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const nullableUuid = uuidSchema.nullable().optional();
const stringList = z.array(z.string().trim().min(1).max(80)).max(40);
const httpsUrl = z.string().url().max(1000).refine((value) => new URL(value).protocol === "https:", "URLs must use HTTPS.");
const safeContentLink = z.string().trim().max(500).default("").refine((value) => {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//") && !/[\u0000-\u001f]/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}, "Links must be site-relative paths or HTTPS URLs.");
const contentSectionSchema = z.object({
  key: z.string().trim().min(1).max(80),
  type: z.enum(["hero", "rich_text", "image", "cta", "service_grid", "product_grid", "custom"]),
  position: z.number().int().min(0).max(100),
  enabled: z.boolean(),
  content: z.record(z.string(), z.unknown()),
}).strict();

const pageSchema = z.object({
  title: z.string().trim().min(1).max(180),
  slug: slugSchema,
  description: z.string().trim().max(5000).default(""),
  sections: z.array(contentSectionSchema).max(50).default([]),
  featuredMediaId: nullableUuid,
}).strict();

const serviceSchema = z.object({
  name: z.string().trim().min(1).max(180),
  slug: slugSchema,
  summary: z.string().trim().min(1).max(3000),
  detail: z.string().trim().max(20000).default(""),
  icon: z.string().trim().min(1).max(80).default("Code2"),
  featuredMediaId: nullableUuid,
  features: stringList.default([]),
  technologies: stringList.default([]),
  featured: z.boolean().default(false),
  position: z.number().int().min(0).max(10000).default(0),
}).strict();

const productSchema = z.object({
  name: z.string().trim().min(1).max(180),
  slug: slugSchema,
  tagline: z.string().trim().max(240).default(""),
  category: z.string().trim().min(1).max(120).default("Product"),
  summary: z.string().trim().min(1).max(3000),
  detail: z.string().trim().max(20000).default(""),
  logoMediaId: nullableUuid,
  coverMediaId: nullableUuid,
  galleryMediaIds: z.array(uuidSchema).max(30).default([]),
  features: stringList.default([]),
  technologies: stringList.default([]),
  websiteUrl: httpsUrl.nullable().optional(),
  ctaText: z.string().trim().min(1).max(100).default("Learn more"),
  featured: z.boolean().default(false),
  position: z.number().int().min(0).max(10000).default(0),
}).strict();

const portfolioSchema = z.object({
  name: z.string().trim().min(1).max(180),
  slug: slugSchema,
  description: z.string().trim().min(1).max(12000),
  category: z.string().trim().min(1).max(120).default("Project"),
  technologies: stringList.default([]),
  thumbnailMediaId: nullableUuid,
  galleryMediaIds: z.array(uuidSchema).max(30).default([]),
  externalUrl: httpsUrl.nullable().optional(),
  featured: z.boolean().default(false),
  position: z.number().int().min(0).max(10000).default(0),
}).strict();

const blogPostSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().min(1).max(200).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  excerpt: z.string().trim().max(2000).default(""),
  content: z.string().trim().max(100000).default(""),
  featuredMediaId: nullableUuid,
  categoryId: nullableUuid,
  tagIds: z.array(uuidSchema).max(20).default([]),
}).strict();

const schemas = {
  pages: pageSchema,
  services: serviceSchema,
  products: productSchema,
  portfolio: portfolioSchema,
  blog: blogPostSchema,
} as const;

const resourceTables = {
  pages: websitePages,
  services,
  products,
  portfolio: portfolioProjects,
  blog: blogPosts,
} as const;

type CmsResource = keyof typeof resourceTables;
type CmsAction = "read" | "create" | "update" | "delete" | "publish";
const resourcePermissions: Record<CmsResource, Record<CmsAction, AdminPermissionKey>> = {
  pages: {
    read: "pages.read", create: "pages.create", update: "pages.update", delete: "pages.delete", publish: "pages.publish",
  },
  services: {
    read: "services.read", create: "services.manage", update: "services.manage", delete: "services.manage", publish: "services.manage",
  },
  products: {
    read: "products.read", create: "products.manage", update: "products.manage", delete: "products.manage", publish: "products.manage",
  },
  portfolio: {
    read: "portfolio.read", create: "portfolio.manage", update: "portfolio.manage", delete: "portfolio.manage", publish: "portfolio.manage",
  },
  blog: {
    read: "blog.read", create: "blog.manage", update: "blog.manage", delete: "blog.manage", publish: "blog.manage",
  },
};

function resourceFrom(value: string | undefined): CmsResource | null {
  return value && value in resourceTables ? value as CmsResource : null;
}

function resourcePermission(action: CmsAction): MiddlewareHandler<ApiEnv> {
  return async (context, next) => {
    const resource = resourceFrom(context.req.param("resource"));
    if (!resource) return context.json({ success: false as const, error: { code: "NOT_FOUND", message: "CMS module not found." } }, 404);
    return requirePermission(resourcePermissions[resource][action])(context, next);
  };
}

function jsonError(context: Context<ApiEnv>, code: string, message: string, status: 400 | 403 | 404 | 409 | 413 | 415 | 429 | 503 = 400) {
  return context.json({ success: false as const, error: { code, message } }, status);
}

async function requestBody<T>(context: Context<ApiEnv>, schema: z.ZodType<T>): Promise<{ data: T } | { response: Response }> {
  let input: unknown;
  try {
    input = await context.req.json();
  } catch {
    return { response: jsonError(context, "INVALID_JSON", "Provide a valid JSON request body.") };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { response: context.json({
      success: false as const,
      error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "The submitted content is invalid." },
    }, 400) };
  }
  return { data: parsed.data };
}

function hasR2Credentials(config: ReturnType<typeof getR2Config>): config is NonNullable<typeof config> {
  return config !== null;
}

function maxUploadBytesForMime(mimeType: string): number {
  return mimeType.startsWith("model/") ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
}

async function getSetting(database: ReturnType<typeof getDatabase>, key: string) {
  const [setting] = await database.select().from(websiteSettings).where(eq(websiteSettings.key, key)).limit(1);
  return setting;
}

async function withSeoImage(database: ReturnType<typeof getDatabase>, metadata: typeof seoMetadata.$inferSelect | undefined) {
  if (!metadata) return null;
  const [media] = metadata.openGraphMediaId ? await database.select({ publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(and(
    eq(mediaAssets.id, metadata.openGraphMediaId), eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt),
  )).limit(1) : [];
  return { ...metadata, openGraphImageUrl: media?.publicUrl ?? null };
}

async function getPublicMenu(database: ReturnType<typeof getDatabase>, key: string) {
  const [menu] = await database.select({ id: navigationMenus.id })
    .from(navigationMenus)
    .where(and(eq(navigationMenus.key, key), eq(navigationMenus.status, "PUBLISHED"), isNull(navigationMenus.deletedAt)))
    .limit(1);
  if (!menu) return [];
  return database.select({
    id: navigationItems.id,
    label: navigationItems.label,
    href: navigationItems.href,
    position: navigationItems.position,
    external: navigationItems.external,
  }).from(navigationItems).where(and(
    eq(navigationItems.menuId, menu.id),
    eq(navigationItems.enabled, true),
    isNull(navigationItems.deletedAt),
  )).orderBy(navigationItems.position);
}

function toPublicContentPath(resource: CmsResource, slug: string) {
  if (resource === "pages") return `/${slug === "home" ? "" : slug}`;
  return resource === "blog" ? `/blog/${slug}` : `/${resource === "portfolio" ? "portfolio" : resource}/${slug}`;
}

cmsRoutes.get("/dashboard", requireAdmin, auditAdminRequest, requirePermission("website.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [pages, publishedPages, draftPages, serviceTotal, productTotal, postTotal] = await Promise.all([
      database.select({ value: count() }).from(websitePages).where(isNull(websitePages.deletedAt)),
      database.select({ value: count() }).from(websitePages).where(and(eq(websitePages.status, "PUBLISHED"), isNull(websitePages.deletedAt))),
      database.select({ value: count() }).from(websitePages).where(and(eq(websitePages.status, "DRAFT"), isNull(websitePages.deletedAt))),
      database.select({ value: count() }).from(services).where(isNull(services.deletedAt)),
      database.select({ value: count() }).from(products).where(isNull(products.deletedAt)),
      database.select({ value: count() }).from(blogPosts).where(isNull(blogPosts.deletedAt)),
    ]);
    const recent = await Promise.all([
      database.select({ id: websitePages.id, title: websitePages.title, updatedAt: websitePages.updatedAt, kind: websitePages.slug }).from(websitePages).where(isNull(websitePages.deletedAt)).orderBy(desc(websitePages.updatedAt)).limit(5),
      database.select({ id: services.id, title: services.name, updatedAt: services.updatedAt, kind: services.slug }).from(services).where(isNull(services.deletedAt)).orderBy(desc(services.updatedAt)).limit(5),
      database.select({ id: products.id, title: products.name, updatedAt: products.updatedAt, kind: products.slug }).from(products).where(isNull(products.deletedAt)).orderBy(desc(products.updatedAt)).limit(5),
      database.select({ id: blogPosts.id, title: blogPosts.title, updatedAt: blogPosts.updatedAt, kind: blogPosts.slug }).from(blogPosts).where(isNull(blogPosts.deletedAt)).orderBy(desc(blogPosts.updatedAt)).limit(5),
    ]);
    const recentUpdates = recent.flat().sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime()).slice(0, 8);
    return context.json({
      success: true as const,
      data: {
        pages: Number(pages[0]?.value ?? 0),
        publishedPages: Number(publishedPages[0]?.value ?? 0),
        draftPages: Number(draftPages[0]?.value ?? 0),
        services: Number(serviceTotal[0]?.value ?? 0),
        products: Number(productTotal[0]?.value ?? 0),
        blogPosts: Number(postTotal[0]?.value ?? 0),
        recentUpdates,
      },
    });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "The CMS database is temporarily unavailable.", 503);
  }
});

cmsRoutes.get("/content/:resource", requireAdmin, auditAdminRequest, resourcePermission("read"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  const table = resourceTables[resource] as unknown as typeof websitePages;
  const query = context.req.query("q")?.trim().slice(0, 100);
  try {
    const database = getDatabase(context.env);
    const filters = [isNull(table.deletedAt)];
    if (query) {
      const nameColumn = resource === "pages" || resource === "blog"
        ? resource === "pages" ? websitePages.title : blogPosts.title
        : resource === "services" ? services.name : resource === "products" ? products.name : portfolioProjects.name;
      filters.push(or(ilike(nameColumn, `%${query}%`), ilike(table.slug, `%${query}%`)) as typeof filters[number]);
    }
    const rows = await database.select().from(table).where(and(...filters)).orderBy(desc(table.updatedAt)).limit(200);
    if (resource === "blog") {
      const postIds = rows.map((row) => row.id);
      const links = postIds.length ? await database.select({ postId: blogPostTags.postId, tagId: blogPostTags.tagId })
        .from(blogPostTags).where(inArray(blogPostTags.postId, postIds)) : [];
      return context.json({ success: true as const, data: rows.map((row) => ({
        ...row,
        tagIds: links.filter((link) => link.postId === row.id).map((link) => link.tagId),
      })) });
    }
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "The CMS database is temporarily unavailable.", 503);
  }
});

cmsRoutes.post("/content/:resource", requireAdmin, auditAdminRequest, resourcePermission("create"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  const parsed = await requestBody(context, schemas[resource] as z.ZodType<unknown>);
  if ("response" in parsed) return parsed.response;
  const table = resourceTables[resource] as unknown as typeof websitePages;
  try {
    const database = getDatabase(context.env);
    const parsedData = parsed.data as Record<string, unknown>;
    const tags = resource === "blog" ? parsedData.tagIds as string[] : undefined;
    delete parsedData.tagIds;
    const created = await database.transaction(async (tx) => {
      const [row] = await tx.insert(table).values({
        ...parsedData,
        createdBy: context.get("admin").id,
        updatedBy: context.get("admin").id,
        ...(resource === "blog" ? { authorId: context.get("admin").id } : {}),
      } as never).returning();
      if (row && resource === "blog" && tags?.length) {
        await tx.insert(blogPostTags).values(tags.map((tagId) => ({ postId: row.id, tagId }))).onConflictDoNothing();
      }
      return row;
    });
    if (!created) return jsonError(context, "CREATE_FAILED", "The content could not be created.", 503);
    return context.json({ success: true as const, data: created }, 201);
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "SLUG_EXISTS" : "CREATE_FAILED", duplicate ? "That slug is already in use." : "The content could not be created.", duplicate ? 409 : 400);
  }
});

cmsRoutes.patch("/content/:resource/:id", requireAdmin, auditAdminRequest, resourcePermission("update"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  if (!id.success) return jsonError(context, "INVALID_ID", "The content identifier is invalid.");
  const parsed = await requestBody(context, schemas[resource].partial() as z.ZodType<unknown>);
  if ("response" in parsed) return parsed.response;
  const table = resourceTables[resource] as unknown as typeof websitePages;
  try {
    const database = getDatabase(context.env);
    const parsedData = parsed.data as Record<string, unknown>;
    const hasTags = resource === "blog" && Object.hasOwn(parsedData, "tagIds");
    const tags = hasTags ? parsedData.tagIds as string[] : undefined;
    delete parsedData.tagIds;
    if (resource === "pages") {
      const [existing] = await database.select({ slug: websitePages.slug, isSystem: websitePages.isSystem })
        .from(websitePages).where(and(eq(websitePages.id, id.data), isNull(websitePages.deletedAt))).limit(1);
      if (existing?.isSystem && typeof parsedData.slug === "string" && parsedData.slug !== existing.slug) {
        return jsonError(context, "SYSTEM_ROUTE_LOCKED", "Essential page route slugs cannot be changed.", 409);
      }
    }
    const updated = await database.transaction(async (tx) => {
      const [row] = await tx.update(table).set({
        ...parsedData,
        updatedBy: context.get("admin").id,
        updatedAt: new Date(),
      } as never).where(and(eq(table.id, id.data), isNull(table.deletedAt))).returning();
      if (!row) return row;
      if (hasTags && resource === "blog") {
        await tx.delete(blogPostTags).where(eq(blogPostTags.postId, id.data));
        if (tags?.length) await tx.insert(blogPostTags).values(tags.map((tagId) => ({ postId: id.data, tagId }))).onConflictDoNothing();
      }
      return row;
    });
    if (!updated) return jsonError(context, "NOT_FOUND", "The content was not found.", 404);
    return context.json({ success: true as const, data: updated });
  } catch (error) {
    const duplicate = error instanceof Error && error.message.toLowerCase().includes("unique");
    return jsonError(context, duplicate ? "SLUG_EXISTS" : "UPDATE_FAILED", duplicate ? "That slug is already in use." : "The content could not be updated.", duplicate ? 409 : 400);
  }
});

cmsRoutes.post("/content/:resource/:id/publish", requireAdmin, auditAdminRequest, resourcePermission("publish"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  const parsedId = uuidSchema.safeParse(context.req.param("id"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  if (!parsedId.success) return jsonError(context, "INVALID_ID", "The content identifier is invalid.");
  const table = resourceTables[resource] as unknown as typeof websitePages;
  try {
    const [updated] = await getDatabase(context.env).update(table).set({
      status: "PUBLISHED",
      publishedAt: new Date(),
      updatedAt: new Date(),
      updatedBy: context.get("admin").id,
    } as never).where(and(eq(table.id, parsedId.data), isNull(table.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "The content was not found.", 404);
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "PUBLISH_FAILED", "The content could not be published.", 400);
  }
});

cmsRoutes.post("/content/:resource/:id/unpublish", requireAdmin, auditAdminRequest, resourcePermission("publish"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  const parsedId = uuidSchema.safeParse(context.req.param("id"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  if (!parsedId.success) return jsonError(context, "INVALID_ID", "The content identifier is invalid.");
  const table = resourceTables[resource] as unknown as typeof websitePages;
  try {
    const [updated] = await getDatabase(context.env).update(table).set({
      status: "DRAFT",
      publishedAt: null,
      updatedAt: new Date(),
      updatedBy: context.get("admin").id,
    } as never).where(and(eq(table.id, parsedId.data), isNull(table.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "The content was not found.", 404);
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UNPUBLISH_FAILED", "The content could not be unpublished.", 400);
  }
});

cmsRoutes.post("/content/:resource/:id/archive", requireAdmin, auditAdminRequest, resourcePermission("publish"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  const parsedId = uuidSchema.safeParse(context.req.param("id"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  if (!parsedId.success) return jsonError(context, "INVALID_ID", "The content identifier is invalid.");
  const table = resourceTables[resource] as unknown as typeof websitePages;
  try {
    const [updated] = await getDatabase(context.env).update(table).set({
      status: "ARCHIVED",
      publishedAt: null,
      updatedAt: new Date(),
      updatedBy: context.get("admin").id,
    } as never).where(and(eq(table.id, parsedId.data), isNull(table.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "The content was not found.", 404);
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "ARCHIVE_FAILED", "The content could not be archived.", 400);
  }
});

cmsRoutes.delete("/content/:resource/:id", requireAdmin, auditAdminRequest, resourcePermission("delete"), async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  const parsedId = uuidSchema.safeParse(context.req.param("id"));
  if (!resource) return jsonError(context, "NOT_FOUND", "CMS module not found.", 404);
  if (!parsedId.success) return jsonError(context, "INVALID_ID", "The content identifier is invalid.");
  try {
    const database = getDatabase(context.env);
    if (resource === "pages") {
      const [page] = await database.select({ isSystem: websitePages.isSystem }).from(websitePages)
        .where(and(eq(websitePages.id, parsedId.data), isNull(websitePages.deletedAt))).limit(1);
      if (!page) return jsonError(context, "NOT_FOUND", "The page was not found.", 404);
      if (page.isSystem) return jsonError(context, "SYSTEM_PAGE_LOCKED", "Essential website pages cannot be deleted.", 409);
    }
    const table = resourceTables[resource] as unknown as typeof websitePages;
    const [deleted] = await database.update(table).set({ deletedAt: new Date(), updatedAt: new Date() } as never)
      .where(and(eq(table.id, parsedId.data), isNull(table.deletedAt))).returning({ id: table.id });
    if (!deleted) return jsonError(context, "NOT_FOUND", "The content was not found.", 404);
    return context.json({ success: true as const, data: { id: deleted.id } });
  } catch {
    return jsonError(context, "DELETE_FAILED", "The content could not be deleted.", 400);
  }
});

const homepageSchema = z.object({
  sections: z.array(z.object({
    key: z.enum(["hero", "about", "services", "products", "startupHub", "contactCta"]),
    enabled: z.boolean(),
    position: z.number().int().min(0).max(100),
    heading: z.string().trim().max(240).default(""),
    description: z.string().trim().max(5000).default(""),
    imageUrl: httpsUrl.nullable().optional(),
    primaryCtaText: z.string().trim().max(100).default(""),
    primaryCtaLink: safeContentLink,
    secondaryCtaText: z.string().trim().max(100).default(""),
    secondaryCtaLink: safeContentLink,
    selectedIds: z.array(uuidSchema).max(100).default([]),
  }).strict()).max(12),
}).strict();

cmsRoutes.get("/homepage", requireAdmin, auditAdminRequest, requirePermission("website.read"), async (context) => {
  try {
    const setting = await getSetting(getDatabase(context.env), "homepage");
    return context.json({ success: true as const, data: {
      sections: Array.isArray(setting?.draftValue.sections) ? setting.draftValue.sections : [],
      published: { sections: Array.isArray(setting?.publishedValue.sections) ? setting.publishedValue.sections : [] },
    } });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "Homepage settings are temporarily unavailable.", 503);
  }
});

cmsRoutes.put("/homepage", requireAdmin, auditAdminRequest, requirePermission("website.update"), async (context) => {
  const parsed = await requestBody(context, homepageSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    await database.insert(websiteSettings).values({
      key: "homepage", draftValue: parsed.data, publishedValue: {}, updatedBy: context.get("admin").id,
    }).onConflictDoUpdate({
      target: websiteSettings.key,
      set: { draftValue: parsed.data, updatedBy: context.get("admin").id, updatedAt: new Date() },
    });
    return context.json({ success: true as const, message: "Homepage draft saved." });
  } catch {
    return jsonError(context, "SAVE_FAILED", "The homepage draft could not be saved.", 503);
  }
});

cmsRoutes.post("/homepage/publish", requireAdmin, auditAdminRequest, requirePermission("website.update"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const setting = await getSetting(database, "homepage");
    if (!setting) return jsonError(context, "DRAFT_REQUIRED", "Save a homepage draft before publishing.", 409);
    await database.update(websiteSettings).set({ publishedValue: setting.draftValue, updatedAt: new Date(), updatedBy: context.get("admin").id })
      .where(eq(websiteSettings.key, "homepage"));
    return context.json({ success: true as const, message: "Homepage published." });
  } catch {
    return jsonError(context, "PUBLISH_FAILED", "The homepage could not be published.", 503);
  }
});

cmsRoutes.get("/navigation", requireAdmin, auditAdminRequest, requirePermission("website.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const rows = await database.select({
      id: navigationItems.id,
      menuId: navigationItems.menuId,
      label: navigationItems.label,
      href: navigationItems.href,
      position: navigationItems.position,
      enabled: navigationItems.enabled,
      external: navigationItems.external,
      menuKey: navigationMenus.key,
    }).from(navigationItems).innerJoin(navigationMenus, eq(navigationItems.menuId, navigationMenus.id))
      .where(isNull(navigationItems.deletedAt)).orderBy(navigationMenus.key, navigationItems.position);
    const setting = await getSetting(database, "site");
    return context.json({ success: true as const, data: { items: rows, site: setting?.draftValue ?? {} } });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "Navigation settings are temporarily unavailable.", 503);
  }
});

const navigationFields = z.object({
  menu: z.enum(["header", "footer"]),
  label: z.string().trim().min(1).max(100),
  href: z.string().trim().min(1).max(500),
  position: z.number().int().min(0).max(500).default(0),
  enabled: z.boolean().default(true),
  external: z.boolean().default(false),
}).strict();

function validateNavigationLink(value: { href?: string | undefined; external?: boolean | undefined }, issueContext: z.RefinementCtx) {
  if (!value.href) return;
  const href = value.href;
  if (value.external === true) {
    try {
      const url = new URL(href);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("unsafe");
    } catch {
      issueContext.addIssue({ code: "custom", message: "External links must use a valid HTTPS URL without credentials." });
    }
  } else if (!href.startsWith("/") || href.startsWith("//") || /[\u0000-\u001f]/.test(href)) {
    issueContext.addIssue({ code: "custom", message: "Internal links must be site-relative paths." });
  }
}

const navigationSchema = navigationFields.superRefine(validateNavigationLink);
const navigationPatchSchema = navigationFields.partial().superRefine(validateNavigationLink);

async function findOrCreateMenu(database: ReturnType<typeof getDatabase>, key: "header" | "footer") {
  const [existing] = await database.select().from(navigationMenus).where(eq(navigationMenus.key, key)).limit(1);
  if (existing) return existing;
  const [created] = await database.insert(navigationMenus).values({ key, name: key === "header" ? "Header navigation" : "Footer links" }).returning();
  return created;
}

cmsRoutes.post("/navigation", requireAdmin, auditAdminRequest, requirePermission("navigation.manage"), async (context) => {
  const parsed = await requestBody(context, navigationSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const menu = await findOrCreateMenu(database, parsed.data.menu);
    if (!menu) return jsonError(context, "SAVE_FAILED", "The navigation menu could not be created.", 503);
    const [created] = await database.insert(navigationItems).values({ menuId: menu.id, ...parsed.data }).returning();
    return context.json({ success: true as const, data: created }, 201);
  } catch {
    return jsonError(context, "SAVE_FAILED", "The navigation item could not be created.", 400);
  }
});

cmsRoutes.patch("/navigation/:id", requireAdmin, auditAdminRequest, requirePermission("navigation.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The navigation item identifier is invalid.");
  const parsed = await requestBody(context, navigationPatchSchema);
  if ("response" in parsed) return parsed.response;
  const { menu: menuKey, ...changes } = parsed.data;
  try {
    const [row] = await getDatabase(context.env).select({ id: navigationItems.id, menuId: navigationItems.menuId })
      .from(navigationItems).where(and(eq(navigationItems.id, id.data), isNull(navigationItems.deletedAt))).limit(1);
    if (!row) return jsonError(context, "NOT_FOUND", "The navigation item was not found.", 404);
    const menu = menuKey ? await findOrCreateMenu(getDatabase(context.env), menuKey) : null;
    const [updated] = await getDatabase(context.env).update(navigationItems).set({
      ...changes, ...(menu ? { menuId: menu.id } : {}), updatedAt: new Date(),
    }).where(eq(navigationItems.id, id.data)).returning();
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "SAVE_FAILED", "The navigation item could not be updated.", 400);
  }
});

cmsRoutes.delete("/navigation/:id", requireAdmin, auditAdminRequest, requirePermission("navigation.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The navigation item identifier is invalid.");
  try {
    const [deleted] = await getDatabase(context.env).update(navigationItems).set({ enabled: false, deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(navigationItems.id, id.data), isNull(navigationItems.deletedAt))).returning({ id: navigationItems.id });
    if (!deleted) return jsonError(context, "NOT_FOUND", "The navigation item was not found.", 404);
    return context.json({ success: true as const, data: deleted });
  } catch {
    return jsonError(context, "DELETE_FAILED", "The navigation item could not be deleted.", 400);
  }
});

const footerSchema = z.object({
  description: z.string().trim().max(1000).default(""),
  columns: z.array(z.object({
    title: z.string().trim().min(1).max(100),
    itemIds: z.array(uuidSchema).max(30),
  }).strict()).max(3).default([]),
  socialLinks: z.array(z.object({ label: z.string().trim().min(1).max(60), href: z.string().url().startsWith("https://").max(500) }).strict()).max(12).default([]),
}).strict();

cmsRoutes.put("/navigation/footer", requireAdmin, auditAdminRequest, requirePermission("navigation.manage"), async (context) => {
  const parsed = await requestBody(context, footerSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const [existing] = await database.select().from(websiteSettings).where(eq(websiteSettings.key, "site")).limit(1);
    const site = { ...(existing?.draftValue ?? {}), footer: parsed.data };
    await database.insert(websiteSettings).values({ key: "site", draftValue: site, publishedValue: site, updatedBy: context.get("admin").id })
      .onConflictDoUpdate({ target: websiteSettings.key, set: { draftValue: site, publishedValue: site, updatedBy: context.get("admin").id, updatedAt: new Date() } });
    return context.json({ success: true as const, message: "Footer settings saved." });
  } catch {
    return jsonError(context, "SAVE_FAILED", "Footer settings could not be saved.", 503);
  }
});

const seoSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(320),
  openGraphImageUrl: httpsUrl.nullable().optional(),
  sitemapEnabled: z.boolean().default(true),
}).strict();

cmsRoutes.get("/seo", requireAdmin, auditAdminRequest, requirePermission("website.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [setting] = await database.select().from(websiteSettings).where(eq(websiteSettings.key, "seo")).limit(1);
    const metadata = await database.select().from(seoMetadata).where(isNull(seoMetadata.deletedAt)).orderBy(desc(seoMetadata.updatedAt)).limit(200);
    return context.json({ success: true as const, data: { draft: setting?.draftValue ?? {}, published: setting?.publishedValue ?? {}, metadata } });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "SEO settings are temporarily unavailable.", 503);
  }
});

cmsRoutes.put("/seo", requireAdmin, auditAdminRequest, requirePermission("seo.manage"), async (context) => {
  const parsed = await requestBody(context, seoSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    await database.insert(websiteSettings).values({ key: "seo", draftValue: parsed.data, publishedValue: {}, updatedBy: context.get("admin").id })
      .onConflictDoUpdate({ target: websiteSettings.key, set: { draftValue: parsed.data, updatedBy: context.get("admin").id, updatedAt: new Date() } });
    return context.json({ success: true as const, message: "SEO draft saved." });
  } catch {
    return jsonError(context, "SAVE_FAILED", "SEO settings could not be saved.", 503);
  }
});

cmsRoutes.post("/seo/publish", requireAdmin, auditAdminRequest, requirePermission("seo.manage"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const setting = await getSetting(database, "seo");
    if (!setting) return jsonError(context, "DRAFT_REQUIRED", "Save SEO settings before publishing.", 409);
    await database.update(websiteSettings).set({ publishedValue: setting.draftValue, updatedBy: context.get("admin").id, updatedAt: new Date() }).where(eq(websiteSettings.key, "seo"));
    return context.json({ success: true as const, message: "SEO settings published." });
  } catch {
    return jsonError(context, "PUBLISH_FAILED", "SEO settings could not be published.", 503);
  }
});

cmsRoutes.get("/blog/taxonomy", requireAdmin, auditAdminRequest, requirePermission("blog.read"), async (context) => {
  try {
    const database = getDatabase(context.env);
    const [categories, tags] = await Promise.all([
      database.select().from(blogCategories).orderBy(blogCategories.name),
      database.select().from(blogTags).orderBy(blogTags.name),
    ]);
    return context.json({ success: true as const, data: { categories, tags } });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "Blog categories and tags are temporarily unavailable.", 503);
  }
});

cmsRoutes.post("/blog/taxonomy", requireAdmin, auditAdminRequest, requirePermission("blog.manage"), async (context) => {
  const parsed = await requestBody(context, z.object({
    kind: z.enum(["category", "tag"]),
    name: z.string().trim().min(1).max(100),
    slug: z.string().trim().max(120).optional(),
  }).strict());
  if ("response" in parsed) return parsed.response;
  const slug = (parsed.data.slug || parsed.data.name).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
  if (!slug) return jsonError(context, "INVALID_SLUG", "Provide a valid category or tag name.");
  try {
    const database = getDatabase(context.env);
    const [created] = parsed.data.kind === "category"
      ? await database.insert(blogCategories).values({ name: parsed.data.name, slug }).returning()
      : await database.insert(blogTags).values({ name: parsed.data.name, slug }).returning();
    return context.json({ success: true as const, data: created }, 201);
  } catch {
    return jsonError(context, "TAXONOMY_SAVE_FAILED", "That category or tag slug may already exist.", 409);
  }
});

cmsRoutes.delete("/blog/taxonomy/:kind/:id", requireAdmin, auditAdminRequest, requirePermission("blog.manage"), async (context) => {
  const kind = context.req.param("kind");
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success || !["category", "tag"].includes(kind)) return jsonError(context, "INVALID_ID", "The category or tag identifier is invalid.");
  try {
    const database = getDatabase(context.env);
    const deleted = kind === "category"
      ? await database.delete(blogCategories).where(eq(blogCategories.id, id.data)).returning({ id: blogCategories.id })
      : await database.delete(blogTags).where(eq(blogTags.id, id.data)).returning({ id: blogTags.id });
    if (!deleted.length) return jsonError(context, "NOT_FOUND", "The category or tag was not found.", 404);
    return context.json({ success: true as const, data: deleted[0] });
  } catch {
    return jsonError(context, "DELETE_FAILED", "The category or tag could not be deleted.", 400);
  }
});

const pageSeoSchema = z.object({
  resourceType: z.enum(["page", "service", "product", "portfolio", "blog"]),
  resourceId: uuidSchema,
  title: z.string().trim().max(180).nullable().optional(),
  description: z.string().trim().max(320).nullable().optional(),
  canonicalUrl: httpsUrl.nullable().optional(),
  robots: z.string().trim().max(120).regex(/^(index|noindex),(follow|nofollow)$/).default("index,follow"),
  openGraphMediaId: nullableUuid,
}).strict();

cmsRoutes.put("/seo/page", requireAdmin, auditAdminRequest, requirePermission("seo.manage"), async (context) => {
  const parsed = await requestBody(context, pageSeoSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const database = getDatabase(context.env);
    const { resourceType, resourceId, ...values } = parsed.data;
    const entityExists = resourceType === "page"
      ? (await database.select({ id: websitePages.id }).from(websitePages).where(and(eq(websitePages.id, resourceId), isNull(websitePages.deletedAt))).limit(1)).length > 0
      : resourceType === "service"
        ? (await database.select({ id: services.id }).from(services).where(and(eq(services.id, resourceId), isNull(services.deletedAt))).limit(1)).length > 0
        : resourceType === "product"
          ? (await database.select({ id: products.id }).from(products).where(and(eq(products.id, resourceId), isNull(products.deletedAt))).limit(1)).length > 0
          : resourceType === "portfolio"
            ? (await database.select({ id: portfolioProjects.id }).from(portfolioProjects).where(and(eq(portfolioProjects.id, resourceId), isNull(portfolioProjects.deletedAt))).limit(1)).length > 0
            : (await database.select({ id: blogPosts.id }).from(blogPosts).where(and(eq(blogPosts.id, resourceId), isNull(blogPosts.deletedAt))).limit(1)).length > 0;
    if (!entityExists) return jsonError(context, "NOT_FOUND", "The content record was not found.", 404);
    const [row] = await database.insert(seoMetadata).values({ resourceType, resourceId, ...values })
      .onConflictDoUpdate({
        target: [seoMetadata.resourceType, seoMetadata.resourceId],
        set: { ...values, updatedAt: new Date() },
      }).returning();
    return context.json({ success: true as const, data: row });
  } catch {
    return jsonError(context, "SAVE_FAILED", "Page SEO metadata could not be saved.", 400);
  }
});

export const mediaUploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "model/gltf-binary", "model/gltf+json"]),
  sizeBytes: z.number().int().positive().max(25 * 1024 * 1024),
  category: z.enum(["website", "product", "service", "startup", "city_asset", "building_model"]).default("website"),
  width: z.number().int().positive().max(16384).nullable().optional(),
  height: z.number().int().positive().max(16384).nullable().optional(),
}).strict().superRefine((value, ctx) => {
  const maxBytes = maxUploadBytesForMime(value.mimeType);
  if (value.sizeBytes > maxBytes) {
    ctx.addIssue({
      code: "custom",
      message: value.mimeType.startsWith("model/") ? "3D assets must be 25 MB or smaller." : "Images must be 10 MB or smaller.",
    });
  }
});

export { verifyMediaSignature };

cmsRoutes.get("/media", requireAdmin, auditAdminRequest, requirePermission("media.read"), async (context) => {
  const query = context.req.query("q")?.trim().slice(0, 100);
  const type = context.req.query("type")?.trim().slice(0, 32);
  const category = context.req.query("category")?.trim().slice(0, 40);
  try {
    const filters = [isNull(mediaAssets.deletedAt)];
    if (query) filters.push(or(ilike(mediaAssets.label, `%${query}%`), ilike(mediaAssets.originalFilename, `%${query}%`)) as typeof filters[number]);
    if (type === "image") filters.push(ilike(mediaAssets.mimeType, "image/%"));
    else if (type === "model") filters.push(ilike(mediaAssets.mimeType, "model/%"));
    else if (type && (type.startsWith("image/") || type.startsWith("model/"))) filters.push(eq(mediaAssets.mimeType, type));
    if (category) filters.push(eq(mediaAssets.category, category));
    const rows = await getDatabase(context.env).select().from(mediaAssets).where(and(...filters)).orderBy(desc(mediaAssets.createdAt)).limit(200);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "The media library is temporarily unavailable.", 503);
  }
});

cmsRoutes.post("/media/upload", requireAdmin, auditAdminRequest, requirePermission("media.manage"), async (context) => {
  const parsed = await requestBody(context, mediaUploadSchema);
  if ("response" in parsed) return parsed.response;
  const config = getR2Config(context.env);
  if (!hasR2Credentials(config)) {
    return jsonError(context, "R2_NOT_CONFIGURED", "Configure the Cloudflare R2 account, bucket credentials, and public URL before uploading media.", 503);
  }
  const extension = fileExtensionForMime(parsed.data.mimeType);
  if (!extension) return jsonError(context, "UNSUPPORTED_MEDIA_TYPE", "Only supported raster images and GLB/GLTF 3D assets can be uploaded.", 415);
  const id = crypto.randomUUID();
  const folder = parsed.data.mimeType.startsWith("model/") ? "models" : "media";
  const objectKey = `${folder}/${id}.${extension}`;
  try {
    const uploadUrl = await createR2PresignedUrl(config, objectKey, "PUT", parsed.data.mimeType, 600);
    const publicUrl = getPublicMediaUrl(config, objectKey);
    const [asset] = await getDatabase(context.env).insert(mediaAssets).values({
      id,
      objectKey,
      originalFilename: parsed.data.filename,
      label: parsed.data.filename,
      category: parsed.data.category,
      mimeType: parsed.data.mimeType,
      sizeBytes: String(parsed.data.sizeBytes),
      width: parsed.data.width ?? null,
      height: parsed.data.height ?? null,
      publicUrl,
      createdBy: context.get("admin").id,
    }).returning();
    return context.json({ success: true as const, data: { asset, uploadUrl, expiresIn: 600 } }, 201);
  } catch {
    return jsonError(context, "UPLOAD_PREPARATION_FAILED", "A secure upload could not be prepared.", 503);
  }
});

cmsRoutes.post("/media/:id/complete", requireAdmin, auditAdminRequest, requirePermission("media.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The media asset identifier is invalid.");
  const config = getR2Config(context.env);
  if (!hasR2Credentials(config)) return jsonError(context, "R2_NOT_CONFIGURED", "Cloudflare R2 is not configured for media uploads.", 503);
  try {
    const database = getDatabase(context.env);
    const [asset] = await database.select().from(mediaAssets).where(and(eq(mediaAssets.id, id.data), isNull(mediaAssets.deletedAt))).limit(1);
    if (!asset) return jsonError(context, "NOT_FOUND", "The media asset was not found.", 404);
    const fileUrl = await createR2PresignedUrl(config, asset.objectKey, "GET", undefined, 60);
    const response = await fetch(fileUrl, { headers: { Range: "bytes=0-31" } });
    if (response.status !== 206) {
      await response.body?.cancel();
      return jsonError(context, "UPLOAD_NOT_FOUND", "The uploaded asset could not be verified. Upload it before completing.", 400);
    }
    const objectType = response.headers.get("content-type")?.split(";")[0]?.trim();
    const totalSize = Number(/^bytes \d+-\d+\/(\d+)$/.exec(response.headers.get("content-range") ?? "")?.[1] ?? 0);
    const maxAllowed = maxUploadBytesForMime(asset.mimeType);
    if (!totalSize || totalSize > maxAllowed || totalSize !== Number(asset.sizeBytes)) {
      await response.body?.cancel();
      return jsonError(context, "FILE_TOO_LARGE", `Asset exceeds the ${Math.round(maxAllowed / (1024 * 1024))} MB limit or size mismatch.`, 413);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > 32 || objectType !== asset.mimeType || !verifyMediaSignature(asset.mimeType, bytes)) {
      return jsonError(context, "INVALID_MEDIA", "The uploaded file does not match the declared file type or signature.", 415);
    }
    const [updated] = await database.update(mediaAssets).set({ isUploaded: true, uploadedAt: new Date(), updatedAt: new Date() })
      .where(eq(mediaAssets.id, id.data)).returning();
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPLOAD_VERIFY_FAILED", "The uploaded asset could not be verified.", 503);
  }
});

cmsRoutes.patch("/media/:id", requireAdmin, auditAdminRequest, requirePermission("media.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The media asset identifier is invalid.");
  const parsed = await requestBody(context, z.object({ label: z.string().trim().min(1).max(255) }).strict());
  if ("response" in parsed) return parsed.response;
  try {
    const [updated] = await getDatabase(context.env).update(mediaAssets).set({ label: parsed.data.label, updatedAt: new Date() })
      .where(and(eq(mediaAssets.id, id.data), isNull(mediaAssets.deletedAt))).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "The media asset was not found.", 404);
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "The media label could not be changed.", 400);
  }
});

cmsRoutes.delete("/media/:id", requireAdmin, auditAdminRequest, requirePermission("media.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The media asset identifier is invalid.");
  const config = getR2Config(context.env);
  if (!hasR2Credentials(config)) return jsonError(context, "R2_NOT_CONFIGURED", "Cloudflare R2 is not configured for media deletion.", 503);
  try {
    const database = getDatabase(context.env);
    const [asset] = await database.select().from(mediaAssets).where(and(eq(mediaAssets.id, id.data), isNull(mediaAssets.deletedAt))).limit(1);
    if (!asset) return jsonError(context, "NOT_FOUND", "The media asset was not found.", 404);
    const [
      pageCount,
      serviceCount,
      productCount,
      portfolioCount,
      postCount,
      seoCount,
      districtCount,
      templateCount,
      startupCount,
      buildingCount,
      portfolioRows,
      productRows,
      settings,
    ] = await Promise.all([
      database.select({ value: count() }).from(websitePages).where(and(eq(websitePages.featuredMediaId, id.data), isNull(websitePages.deletedAt))),
      database.select({ value: count() }).from(services).where(and(eq(services.featuredMediaId, id.data), isNull(services.deletedAt))),
      database.select({ value: count() }).from(products).where(and(or(eq(products.logoMediaId, id.data), eq(products.coverMediaId, id.data)), isNull(products.deletedAt))),
      database.select({ value: count() }).from(portfolioProjects).where(and(eq(portfolioProjects.thumbnailMediaId, id.data), isNull(portfolioProjects.deletedAt))),
      database.select({ value: count() }).from(blogPosts).where(and(eq(blogPosts.featuredMediaId, id.data), isNull(blogPosts.deletedAt))),
      database.select({ value: count() }).from(seoMetadata).where(and(eq(seoMetadata.openGraphMediaId, id.data), isNull(seoMetadata.deletedAt))),
      database.select({ value: count() }).from(cityDistricts).where(and(eq(cityDistricts.imageMediaId, id.data), isNull(cityDistricts.deletedAt))),
      database.select({ value: count() }).from(cityBuildingTemplates).where(and(or(eq(cityBuildingTemplates.modelMediaId, id.data), eq(cityBuildingTemplates.previewMediaId, id.data)), isNull(cityBuildingTemplates.deletedAt))),
      database.select({ value: count() }).from(startups).where(and(or(eq(startups.logoMediaId, id.data), eq(startups.coverMediaId, id.data)), isNull(startups.deletedAt))),
      database.select({ value: count() }).from(cityBuildings).where(and(eq(cityBuildings.logoMediaId, id.data), isNull(cityBuildings.deletedAt))),
      database.select({ galleryMediaIds: portfolioProjects.galleryMediaIds }).from(portfolioProjects).where(isNull(portfolioProjects.deletedAt)),
      database.select({ galleryMediaIds: products.galleryMediaIds }).from(products).where(isNull(products.deletedAt)),
      database.select({ key: websiteSettings.key, draftValue: websiteSettings.draftValue, publishedValue: websiteSettings.publishedValue }).from(websiteSettings).where(inArray(websiteSettings.key, ["homepage", "seo"])),
    ]);
    const galleryUsesAsset = portfolioRows.some((row) => row.galleryMediaIds.includes(id.data))
      || productRows.some((row) => row.galleryMediaIds.includes(id.data));
    const settingsUseAsset = settings.some((setting) => JSON.stringify([setting.draftValue, setting.publishedValue]).includes(asset.publicUrl));
    if (
      [pageCount, serviceCount, productCount, portfolioCount, postCount, seoCount, districtCount, templateCount, startupCount, buildingCount]
        .some((rows) => Number(rows[0]?.value ?? 0) > 0)
      || galleryUsesAsset
      || settingsUseAsset
    ) {
      return jsonError(context, "MEDIA_IN_USE", "This asset is referenced by website or city content and cannot be deleted yet.", 409);
    }
    const url = await createR2PresignedUrl(config, asset.objectKey, "DELETE", undefined, 60);
    const deletion = await fetch(url, { method: "DELETE" });
    if (!deletion.ok && deletion.status !== 404) return jsonError(context, "R2_DELETE_FAILED", "Cloudflare R2 did not accept the deletion.", 503);
    await database.update(mediaAssets).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(mediaAssets.id, id.data));
    return context.json({ success: true as const, data: { id: id.data } });
  } catch {
    return jsonError(context, "DELETE_FAILED", "The media asset could not be deleted.", 503);
  }
});

cmsRoutes.get("/inquiries", requireAdmin, auditAdminRequest, requirePermission("inquiries.read"), async (context) => {
  const status = context.req.query("status");
  const search = context.req.query("q")?.trim().slice(0, 100);
  try {
    const filters = [notLike(contactSubmissions.subject, "[PROGRAM:%")];
    if (status && ["NEW", "IN_PROGRESS", "RESOLVED", "SPAM"].includes(status)) filters.push(eq(contactSubmissions.status, status as "NEW" | "IN_PROGRESS" | "RESOLVED" | "SPAM"));
    if (search) filters.push(or(ilike(contactSubmissions.name, `%${search}%`), ilike(contactSubmissions.email, `%${search}%`), ilike(contactSubmissions.subject, `%${search}%`)) as never);
    const rows = await getDatabase(context.env).select({
      id: contactSubmissions.id,
      name: contactSubmissions.name,
      email: contactSubmissions.email,
      subject: contactSubmissions.subject,
      message: contactSubmissions.message,
      status: contactSubmissions.status,
      isRead: contactSubmissions.isRead,
      internalNotes: contactSubmissions.internalNotes,
      createdAt: contactSubmissions.createdAt,
      updatedAt: contactSubmissions.updatedAt,
    }).from(contactSubmissions)
      .where(filters.length ? and(...filters) : undefined).orderBy(desc(contactSubmissions.createdAt)).limit(200);
    return context.json({ success: true as const, data: rows });
  } catch {
    return jsonError(context, "CMS_UNAVAILABLE", "Contact inquiries are temporarily unavailable.", 503);
  }
});

cmsRoutes.patch("/inquiries/:id", requireAdmin, auditAdminRequest, requirePermission("inquiries.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The inquiry identifier is invalid.");
  const schema = z.object({ status: z.enum(["NEW", "IN_PROGRESS", "RESOLVED", "SPAM"]).optional(), isRead: z.boolean().optional(), internalNotes: z.string().max(10000).optional() }).strict();
  const parsed = await requestBody(context, schema);
  if ("response" in parsed) return parsed.response;
  if (Object.keys(parsed.data).length === 0) return jsonError(context, "EMPTY_UPDATE", "Provide at least one inquiry field to change.");
  try {
    const [updated] = await getDatabase(context.env).update(contactSubmissions)
      .set({ ...parsed.data, updatedAt: new Date() }).where(eq(contactSubmissions.id, id.data)).returning();
    if (!updated) return jsonError(context, "NOT_FOUND", "The inquiry was not found.", 404);
    return context.json({ success: true as const, data: updated });
  } catch {
    return jsonError(context, "UPDATE_FAILED", "The inquiry could not be updated.", 400);
  }
});

cmsRoutes.delete("/inquiries/:id", requireAdmin, auditAdminRequest, requirePermission("inquiries.manage"), async (context) => {
  const id = uuidSchema.safeParse(context.req.param("id"));
  if (!id.success) return jsonError(context, "INVALID_ID", "The inquiry identifier is invalid.");
  try {
    const [deleted] = await getDatabase(context.env).delete(contactSubmissions).where(eq(contactSubmissions.id, id.data)).returning({ id: contactSubmissions.id });
    if (!deleted) return jsonError(context, "NOT_FOUND", "The inquiry was not found.", 404);
    return context.json({ success: true as const, data: deleted });
  } catch {
    return jsonError(context, "DELETE_FAILED", "The inquiry could not be deleted.", 400);
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(32).refine((value) => !value || /^[0-9+\-\s()]{6,32}$/.test(value), "Enter a valid phone number.").optional().default(""),
  service: z.string().trim().max(160).optional().default(""),
  subject: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(5000),
}).strict();

publicCmsRoutes.post("/contact", async (context) => {
  context.header("Cache-Control", "no-store");
  const allowedOrigins = context.env.PUBLIC_WEB_ORIGIN || context.env.ADMIN_WEB_ORIGIN;
  if (!isRequestOriginAllowed(context, allowedOrigins, "http://localhost:3000") || context.req.header("x-contact-form") !== "1") {
    return jsonError(context, "REQUEST_REJECTED", "This contact request could not be verified.", 403);
  }
  const parsed = await requestBody(context, contactSchema);
  if ("response" in parsed) return parsed.response;
  if (!context.env.DATABASE_URL) return jsonError(context, "CONTACT_UNAVAILABLE", "The contact service is not configured.", 503);
  try {
    const database = getDatabase(context.env);
    const ip = (context.req.header("cf-connecting-ip") ?? context.req.header("x-forwarded-for")?.split(",")[0]?.trim()) || "unknown";
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${context.env.DATABASE_URL}:${ip}`));
    const ipHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const recent = await database.select({ value: count() }).from(contactSubmissions).where(and(
      eq(contactSubmissions.ipHash, ipHash),
      gt(contactSubmissions.createdAt, new Date(Date.now() - 15 * 60 * 1000)),
    ));
    if (Number(recent[0]?.value ?? 0) >= 5) return jsonError(context, "RATE_LIMITED", "Too many messages were sent from this connection. Try again later.", 429);
    const contactMetaLines: string[] = [];
    if (parsed.data.service) contactMetaLines.push(`Requested service: ${parsed.data.service}`);
    if (parsed.data.phone) contactMetaLines.push(`Phone: ${parsed.data.phone}`);
    const storedMessage = contactMetaLines.length
      ? `${contactMetaLines.join("\n")}\n\n${parsed.data.message}`
      : parsed.data.message;
    const [created] = await database.insert(contactSubmissions).values({
      name: parsed.data.name,
      email: parsed.data.email,
      subject: parsed.data.subject,
      message: storedMessage,
      ipHash,
    }).returning({ id: contactSubmissions.id });
    if (created?.id) {
      const submissionReference = `INQ-${created.id.slice(0, 8).toUpperCase()}`;
      const siteOrigin = context.env.PUBLIC_WEB_ORIGIN || context.env.ADMIN_WEB_ORIGIN || "https://imperiial.tech";
      const emailSettings = await getEmailSettings(database, context.env ?? {});
      const supportMailbox = validateEmailAddress(emailSettings.replyTo) ?? "support@imperiialco.tech";
      const inquiryRecipients = Array.from(new Set([supportMailbox, ...emailSettings.adminRecipients]));
      await dispatchEmailBackground(context, Promise.all([
        sendTemplatedEmail(database, context.env ?? {}, {
          to: parsed.data.email,
          templateKey: "contact_confirmation",
          variables: {
            ownerName: parsed.data.name,
            subject: parsed.data.subject,
            submissionReference,
            dashboardUrl: siteOrigin,
          },
          idempotencyKey: `contact:confirm:${created.id}`,
        }),
        sendTemplatedEmail(database, context.env ?? {}, {
          to: inquiryRecipients,
          replyTo: parsed.data.email,
          templateKey: "admin_contact_inquiry",
          variables: {
            ownerName: parsed.data.name,
            ownerEmail: parsed.data.email,
            subject: parsed.data.subject,
            reason: storedMessage,
            submissionReference,
            dashboardUrl: `${siteOrigin.replace(/\/$/, "")}/admin/website/inquiries`,
          },
          idempotencyKey: `contact:admin:${created.id}`,
        }),
      ]));
    }
    return context.json({ success: true as const, data: { id: created?.id }, message: "Inquiry received." }, 201);
  } catch {
    return jsonError(context, "CONTACT_UNAVAILABLE", "The contact service is temporarily unavailable.", 503);
  }
});

// Public responses expose published records only. Draft fields remain private to the admin routes above.
publicCmsRoutes.get("/public/site", async (context) => {
  try {
    const database = getDatabase(context.env);
    const [site, seo, homepage, header, footer] = await Promise.all([
      getSetting(database, "site"), getSetting(database, "seo"), getSetting(database, "homepage"),
      getPublicMenu(database, "header"), getPublicMenu(database, "footer"),
    ]);
    return context.json({ success: true as const, data: {
      site: site?.publishedValue ?? {}, seo: seo?.publishedValue ?? {}, homepage: homepage?.publishedValue ?? { sections: [] },
      navigation: { header, footer },
    } });
  } catch {
    return context.json({ success: true as const, data: null });
  }
});

publicCmsRoutes.get("/public/pages/:slug", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return jsonError(context, "NOT_FOUND", "Page not found.", 404);
  try {
    const database = getDatabase(context.env);
    const [page] = await database.select().from(websitePages).where(and(
      eq(websitePages.slug, slug), eq(websitePages.status, "PUBLISHED"), isNull(websitePages.deletedAt),
    )).limit(1);
    if (!page) return jsonError(context, "NOT_FOUND", "Page not found.", 404);
    const [seo] = await database.select().from(seoMetadata).where(and(
      eq(seoMetadata.resourceType, "page"), eq(seoMetadata.resourceId, page.id), isNull(seoMetadata.deletedAt),
    )).limit(1);
    const [featuredMedia] = page.featuredMediaId ? await database.select({ publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(and(
      eq(mediaAssets.id, page.featuredMediaId), eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt),
    )).limit(1) : [];
    return context.json({ success: true as const, data: { ...page, featuredImageUrl: featuredMedia?.publicUrl ?? null, seo: await withSeoImage(database, seo) } });
  } catch {
    return context.json({ success: true as const, data: null });
  }
});

publicCmsRoutes.get("/public/content/:resource", async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  if (!resource || resource === "pages") return jsonError(context, "NOT_FOUND", "Public content not found.", 404);
  try {
    const table = resourceTables[resource] as unknown as typeof websitePages;
    const rows = await getDatabase(context.env).select().from(table)
      .where(and(eq(table.status, "PUBLISHED"), isNull(table.deletedAt)))
      .orderBy(desc(table.updatedAt)).limit(100);
    if (resource !== "blog") {
      const ordered = [...rows].sort((left, right) => Number("position" in left ? left.position : 0) - Number("position" in right ? right.position : 0));
      const resourceType = resource === "services" ? "service" : resource === "products" ? "product" : "portfolio";
      const resourceIds = ordered.map((row) => row.id);
      const metadata = resourceIds.length ? await getDatabase(context.env).select().from(seoMetadata).where(and(
        eq(seoMetadata.resourceType, resourceType), inArray(seoMetadata.resourceId, resourceIds), isNull(seoMetadata.deletedAt),
      )) : [];
      const mediaIds = new Set<string>();
      for (const row of ordered) {
        for (const field of ["featuredMediaId", "logoMediaId", "coverMediaId", "thumbnailMediaId"] as const) {
          const mediaId = (row as unknown as Record<string, unknown>)[field];
          if (typeof mediaId === "string") mediaIds.add(mediaId);
        }
        if ("galleryMediaIds" in row && Array.isArray(row.galleryMediaIds)) {
          for (const mediaId of row.galleryMediaIds) if (typeof mediaId === "string") mediaIds.add(mediaId);
        }
      }
      for (const item of metadata) if (item.openGraphMediaId) mediaIds.add(item.openGraphMediaId);
      const mediaRows = mediaIds.size ? await getDatabase(context.env).select({ id: mediaAssets.id, publicUrl: mediaAssets.publicUrl })
        .from(mediaAssets).where(and(inArray(mediaAssets.id, [...mediaIds]), eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt))) : [];
      const mediaUrls = new Map(mediaRows.map((media) => [media.id, media.publicUrl]));
      return context.json({ success: true as const, data: ordered.map((row) => ({
        ...row,
        featuredMediaUrl: "featuredMediaId" in row && typeof row.featuredMediaId === "string" ? mediaUrls.get(row.featuredMediaId) ?? null : null,
        logoUrl: "logoMediaId" in row && typeof row.logoMediaId === "string" ? mediaUrls.get(row.logoMediaId) ?? null : null,
        coverUrl: "coverMediaId" in row && typeof row.coverMediaId === "string" ? mediaUrls.get(row.coverMediaId) ?? null : null,
        thumbnailUrl: "thumbnailMediaId" in row && typeof row.thumbnailMediaId === "string" ? mediaUrls.get(row.thumbnailMediaId) ?? null : null,
        galleryMediaUrls: "galleryMediaIds" in row && Array.isArray(row.galleryMediaIds) ? row.galleryMediaIds.map((mediaId) => mediaUrls.get(String(mediaId))).filter((url): url is string => Boolean(url)) : [],
        seo: (() => {
          const item = metadata.find((entry) => entry.resourceId === row.id);
          return item ? { ...item, openGraphImageUrl: item.openGraphMediaId ? mediaUrls.get(item.openGraphMediaId) ?? null : null } : null;
        })(),
      })) });
    }
    rows.sort((left, right) => (right.publishedAt?.getTime() ?? 0) - (left.publishedAt?.getTime() ?? 0));
    const postIds = rows.map((row) => row.id);
    const metadata = postIds.length ? await getDatabase(context.env).select().from(seoMetadata).where(and(
      eq(seoMetadata.resourceType, "blog"), inArray(seoMetadata.resourceId, postIds), isNull(seoMetadata.deletedAt),
    )) : [];
    const tagLinks = postIds.length ? await getDatabase(context.env).select({ postId: blogPostTags.postId, tag: blogTags.name, tagSlug: blogTags.slug })
      .from(blogPostTags).innerJoin(blogTags, eq(blogTags.id, blogPostTags.tagId)).where(inArray(blogPostTags.postId, postIds)) : [];
    const categoryIds = rows.flatMap((row) => "categoryId" in row && typeof row.categoryId === "string" ? [row.categoryId] : []);
    const categories = categoryIds.length ? await getDatabase(context.env).select().from(blogCategories).where(inArray(blogCategories.id, categoryIds)) : [];
    const authorIds = rows.flatMap((row) => "authorId" in row && typeof row.authorId === "string" ? [row.authorId] : []);
    const authors = authorIds.length ? await getDatabase(context.env).select({ id: adminUsers.id, displayName: adminUsers.displayName })
      .from(adminUsers).where(inArray(adminUsers.id, authorIds)) : [];
    const featuredMediaIds = [...new Set([
      ...rows.flatMap((row) => "featuredMediaId" in row && typeof row.featuredMediaId === "string" ? [row.featuredMediaId] : []),
      ...metadata.flatMap((item) => item.openGraphMediaId ? [item.openGraphMediaId] : []),
    ])];
    const mediaRows = featuredMediaIds.length ? await getDatabase(context.env).select({ id: mediaAssets.id, publicUrl: mediaAssets.publicUrl })
      .from(mediaAssets).where(and(inArray(mediaAssets.id, featuredMediaIds), eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt))) : [];
    const data = rows.map((row) => ({
      ...row,
      featuredImageUrl: "featuredMediaId" in row && typeof row.featuredMediaId === "string" ? mediaRows.find((media) => media.id === row.featuredMediaId)?.publicUrl ?? null : null,
      category: categories.find((category) => "categoryId" in row && category.id === row.categoryId) ?? null,
      tags: tagLinks.filter((tag) => tag.postId === row.id),
      author: authors.find((author) => "authorId" in row && author.id === row.authorId)?.displayName ?? "Imperiial.tech",
      seo: (() => {
        const item = metadata.find((entry) => entry.resourceId === row.id);
        return item ? { ...item, openGraphImageUrl: item.openGraphMediaId ? mediaRows.find((media) => media.id === item.openGraphMediaId)?.publicUrl ?? null : null } : null;
      })(),
    }));
    return context.json({ success: true as const, data });
  } catch {
    return context.json({ success: true as const, data: [] });
  }
});

publicCmsRoutes.get("/public/content/:resource/:slug", async (context) => {
  const resource = resourceFrom(context.req.param("resource"));
  const slug = context.req.param("slug");
  if (!resource || resource === "pages" || resource === "blog" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return jsonError(context, "NOT_FOUND", "Published content was not found.", 404);
  }
  try {
    const database = getDatabase(context.env);
    const table = resourceTables[resource] as unknown as typeof websitePages;
    const [row] = await database.select().from(table).where(and(
      eq(table.slug, slug), eq(table.status, "PUBLISHED"), isNull(table.deletedAt),
    )).limit(1);
    if (!row) return jsonError(context, "NOT_FOUND", "Published content was not found.", 404);
    const resourceType = resource === "services" ? "service" : resource === "products" ? "product" : "portfolio";
    const [seo] = await database.select().from(seoMetadata).where(and(
      eq(seoMetadata.resourceType, resourceType), eq(seoMetadata.resourceId, row.id), isNull(seoMetadata.deletedAt),
    )).limit(1);
    const mediaIds = new Set<string>();
    for (const field of ["featuredMediaId", "logoMediaId", "coverMediaId", "thumbnailMediaId"] as const) {
      const mediaId = (row as unknown as Record<string, unknown>)[field];
      if (typeof mediaId === "string") mediaIds.add(mediaId);
    }
    if ("galleryMediaIds" in row && Array.isArray(row.galleryMediaIds)) {
      for (const mediaId of row.galleryMediaIds) if (typeof mediaId === "string") mediaIds.add(mediaId);
    }
    if (seo?.openGraphMediaId) mediaIds.add(seo.openGraphMediaId);
    const media = mediaIds.size ? await database.select({ id: mediaAssets.id, publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(and(
      inArray(mediaAssets.id, [...mediaIds]), eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt),
    )) : [];
    const mediaUrls = new Map(media.map((item) => [item.id, item.publicUrl]));
    const result = {
      ...row,
      featuredMediaUrl: "featuredMediaId" in row && typeof row.featuredMediaId === "string" ? mediaUrls.get(row.featuredMediaId) ?? null : null,
      logoUrl: "logoMediaId" in row && typeof row.logoMediaId === "string" ? mediaUrls.get(row.logoMediaId) ?? null : null,
      coverUrl: "coverMediaId" in row && typeof row.coverMediaId === "string" ? mediaUrls.get(row.coverMediaId) ?? null : null,
      thumbnailUrl: "thumbnailMediaId" in row && typeof row.thumbnailMediaId === "string" ? mediaUrls.get(row.thumbnailMediaId) ?? null : null,
      galleryMediaUrls: "galleryMediaIds" in row && Array.isArray(row.galleryMediaIds) ? row.galleryMediaIds.map((id) => mediaUrls.get(String(id))).filter((url): url is string => Boolean(url)) : [],
      seo: seo ? { ...seo, openGraphImageUrl: seo.openGraphMediaId ? mediaUrls.get(seo.openGraphMediaId) ?? null : null } : null,
    };
    return context.json({ success: true as const, data: result });
  } catch {
    return context.json({ success: true as const, data: null });
  }
});

publicCmsRoutes.get("/public/blog/:slug", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return jsonError(context, "NOT_FOUND", "Article not found.", 404);
  try {
    const database = getDatabase(context.env);
    const [post] = await database.select().from(blogPosts).where(and(
      eq(blogPosts.slug, slug), eq(blogPosts.status, "PUBLISHED"), isNull(blogPosts.deletedAt),
    )).limit(1);
    if (!post) return jsonError(context, "NOT_FOUND", "Article not found.", 404);
    const [seo] = await database.select().from(seoMetadata).where(and(
      eq(seoMetadata.resourceType, "blog"), eq(seoMetadata.resourceId, post.id), isNull(seoMetadata.deletedAt),
    )).limit(1);
    const [category] = post.categoryId ? await database.select().from(blogCategories).where(eq(blogCategories.id, post.categoryId)).limit(1) : [];
    const tags = await database.select({ name: blogTags.name, slug: blogTags.slug }).from(blogPostTags)
      .innerJoin(blogTags, eq(blogTags.id, blogPostTags.tagId)).where(eq(blogPostTags.postId, post.id));
    const [author] = post.authorId ? await database.select({ displayName: adminUsers.displayName }).from(adminUsers).where(eq(adminUsers.id, post.authorId)).limit(1) : [];
    const [featuredMedia] = post.featuredMediaId ? await database.select({ publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(and(
      eq(mediaAssets.id, post.featuredMediaId), eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt),
    )).limit(1) : [];
    return context.json({ success: true as const, data: { ...post, featuredImageUrl: featuredMedia?.publicUrl ?? null, category: category ?? null, tags, author: author?.displayName ?? "Imperiial.tech", seo: await withSeoImage(database, seo) } });
  } catch {
    return context.json({ success: true as const, data: null });
  }
});

publicCmsRoutes.get("/public/seo/sitemap", async (context) => {
  try {
    const database = getDatabase(context.env);
    const seoSettings = await getSetting(database, "seo");
    if (seoSettings?.publishedValue.sitemapEnabled === false) return context.json({ success: true as const, data: [] });
    const [pages, posts, publicServices, publicProducts] = await Promise.all([
      database.select({ id: websitePages.id, slug: websitePages.slug, updatedAt: websitePages.updatedAt }).from(websitePages).where(and(eq(websitePages.status, "PUBLISHED"), isNull(websitePages.deletedAt))),
      database.select({ id: blogPosts.id, slug: blogPosts.slug, updatedAt: blogPosts.updatedAt }).from(blogPosts).where(and(eq(blogPosts.status, "PUBLISHED"), isNull(blogPosts.deletedAt))),
      database.select({ id: services.id, slug: services.slug, updatedAt: services.updatedAt }).from(services).where(and(eq(services.status, "PUBLISHED"), isNull(services.deletedAt))),
      database.select({ id: products.id, slug: products.slug, updatedAt: products.updatedAt }).from(products).where(and(eq(products.status, "PUBLISHED"), isNull(products.deletedAt))),
    ]);
    const noIndex = await database.select({ resourceType: seoMetadata.resourceType, resourceId: seoMetadata.resourceId }).from(seoMetadata)
      .where(and(or(eq(seoMetadata.robots, "noindex,follow"), eq(seoMetadata.robots, "noindex,nofollow")), isNull(seoMetadata.deletedAt)));
    const noIndexSet = new Set(noIndex.map((entry) => `${entry.resourceType}:${entry.resourceId}`));
    return context.json({ success: true as const, data: [
      ...pages.filter((page) => page.slug !== "portfolio" && !noIndexSet.has(`page:${page.id}`)).map((page) => ({ path: toPublicContentPath("pages", page.slug), updatedAt: page.updatedAt })),
      ...publicServices.filter((item) => !noIndexSet.has(`service:${item.id}`)).map((item) => ({ path: toPublicContentPath("services", item.slug), updatedAt: item.updatedAt })),
      ...publicProducts.filter((item) => !noIndexSet.has(`product:${item.id}`)).map((item) => ({ path: toPublicContentPath("products", item.slug), updatedAt: item.updatedAt })),
      ...posts.filter((post) => !noIndexSet.has(`blog:${post.id}`)).map((post) => ({ path: toPublicContentPath("blog", post.slug), updatedAt: post.updatedAt })),
    ] });
  } catch {
    return context.json({ success: true as const, data: [] });
  }
});

