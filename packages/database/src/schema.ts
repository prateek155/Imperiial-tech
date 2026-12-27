import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const adminUserStatus = pgEnum("admin_user_status", ["ACTIVE", "SUSPENDED"]);
export const contentStatus = pgEnum("content_status", ["DRAFT", "PUBLISHED", "ARCHIVED"]);
export const inquiryStatus = pgEnum("inquiry_status", ["NEW", "IN_PROGRESS", "RESOLVED", "SPAM"]);
export const plotStatus = pgEnum("plot_status", ["AVAILABLE", "RESERVED", "PENDING_APPROVAL", "OCCUPIED", "INACTIVE"]);
export const startupApplicationStatus = pgEnum("startup_application_status", ["PENDING", "INFO_REQUESTED", "APPROVED", "REJECTED", "SUSPENDED"]);
export const startupOwnerStatus = pgEnum("startup_owner_status", ["ACTIVE", "SUSPENDED"]);

export const adminRoles = pgTable("admin_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description").notNull(),
  isSystem: boolean("is_system").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminPermissions = pgTable("admin_permissions", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  module: varchar("module", { length: 64 }).notNull(),
  action: varchar("action", { length: 64 }).notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminRolePermissions = pgTable("admin_role_permissions", {
  roleId: uuid("role_id").notNull().references(() => adminRoles.id, { onDelete: "cascade" }),
  permissionId: uuid("permission_id").notNull().references(() => adminPermissions.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.roleId, table.permissionId] }),
  index("admin_role_permissions_permission_idx").on(table.permissionId),
]);

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  firebaseUid: varchar("firebase_uid", { length: 128 }).notNull().unique(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  displayName: varchar("display_name", { length: 160 }),
  status: adminUserStatus("status").notNull().default("ACTIVE"),
  isInitialSuperAdmin: boolean("is_initial_super_admin").notNull().default(false),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("admin_users_initial_super_admin_idx").on(table.isInitialSuperAdmin)
    .where(sql`${table.isInitialSuperAdmin} = true`),
  index("admin_users_status_idx").on(table.status),
]);

export const adminUserRoles = pgTable("admin_user_roles", {
  adminUserId: uuid("admin_user_id").notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
  roleId: uuid("role_id").notNull().references(() => adminRoles.id, { onDelete: "restrict" }),
  assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.adminUserId, table.roleId] }),
  index("admin_user_roles_role_idx").on(table.roleId),
]);

export const adminSessions = pgTable("admin_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminUserId: uuid("admin_user_id").notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("admin_sessions_admin_user_idx").on(table.adminUserId),
  index("admin_sessions_expiry_idx").on(table.expiresAt),
]);

export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminUserId: uuid("admin_user_id").references(() => adminUsers.id, { onDelete: "set null" }),
  event: varchar("event", { length: 120 }).notNull(),
  resource: varchar("resource", { length: 120 }),
  resourceId: varchar("resource_id", { length: 160 }),
  outcome: varchar("outcome", { length: 32 }).notNull().default("SUCCESS"),
  metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>(),
  requestId: varchar("request_id", { length: 128 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("admin_audit_logs_admin_user_idx").on(table.adminUserId),
  index("admin_audit_logs_event_idx").on(table.event),
  index("admin_audit_logs_created_at_idx").on(table.createdAt),
]);

const managedFields = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  objectKey: varchar("object_key", { length: 512 }).notNull().unique(),
  originalFilename: varchar("original_filename", { length: 255 }).notNull(),
  label: varchar("label", { length: 255 }).notNull(),
  category: varchar("category", { length: 64 }).notNull().default("website"),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  sizeBytes: varchar("size_bytes", { length: 20 }).notNull(),
  width: integer("width"),
  height: integer("height"),
  publicUrl: text("public_url").notNull(),
  isUploaded: boolean("is_uploaded").notNull().default(false),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  index("media_assets_mime_idx").on(table.mimeType),
  index("media_assets_created_idx").on(table.createdAt),
]);

export const websitePages = pgTable("website_pages", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 180 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  description: text("description").notNull().default(""),
  featuredMediaId: uuid("featured_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  sections: jsonb("sections").$type<Array<Record<string, unknown>>>().notNull().default([]),
  isSystem: boolean("is_system").notNull().default(false),
  status: contentStatus("status").notNull().default("DRAFT"),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...managedFields,
}, (table) => [
  index("website_pages_status_idx").on(table.status),
  index("website_pages_deleted_idx").on(table.deletedAt),
]);

export const websiteSettings = pgTable("website_settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  draftValue: jsonb("draft_value").$type<Record<string, unknown>>().notNull().default({}),
  publishedValue: jsonb("published_value").$type<Record<string, unknown>>().notNull().default({}),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
});

export const navigationMenus = pgTable("navigation_menus", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  status: contentStatus("status").notNull().default("PUBLISHED"),
  ...managedFields,
});

export const navigationItems = pgTable("navigation_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  menuId: uuid("menu_id").notNull().references(() => navigationMenus.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id").references((): AnyPgColumn => navigationItems.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 100 }).notNull(),
  href: varchar("href", { length: 500 }).notNull(),
  position: integer("position").notNull().default(0),
  enabled: boolean("enabled").notNull().default(true),
  external: boolean("external").notNull().default(false),
  ...managedFields,
}, (table) => [index("navigation_items_menu_position_idx").on(table.menuId, table.position)]);

export const services = pgTable("services", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  summary: text("summary").notNull(),
  detail: text("detail").notNull().default(""),
  icon: varchar("icon", { length: 80 }).notNull().default("Code2"),
  featuredMediaId: uuid("featured_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  features: jsonb("features").$type<string[]>().notNull().default([]),
  technologies: jsonb("technologies").$type<string[]>().notNull().default([]),
  featured: boolean("featured").notNull().default(false),
  position: integer("position").notNull().default(0),
  status: contentStatus("status").notNull().default("DRAFT"),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...managedFields,
}, (table) => [index("services_status_position_idx").on(table.status, table.position)]);

export const products = pgTable("products", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  tagline: varchar("tagline", { length: 240 }).notNull().default(""),
  category: varchar("category", { length: 120 }).notNull().default("Product"),
  summary: text("summary").notNull(),
  detail: text("detail").notNull().default(""),
  logoMediaId: uuid("logo_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  coverMediaId: uuid("cover_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  galleryMediaIds: jsonb("gallery_media_ids").$type<string[]>().notNull().default([]),
  features: jsonb("features").$type<string[]>().notNull().default([]),
  technologies: jsonb("technologies").$type<string[]>().notNull().default([]),
  websiteUrl: varchar("website_url", { length: 1000 }),
  ctaText: varchar("cta_text", { length: 100 }).notNull().default("Learn more"),
  featured: boolean("featured").notNull().default(false),
  position: integer("position").notNull().default(0),
  status: contentStatus("status").notNull().default("DRAFT"),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...managedFields,
}, (table) => [index("products_status_position_idx").on(table.status, table.position)]);

export const portfolioProjects = pgTable("portfolio_projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  description: text("description").notNull(),
  category: varchar("category", { length: 120 }).notNull().default("Project"),
  technologies: jsonb("technologies").$type<string[]>().notNull().default([]),
  thumbnailMediaId: uuid("thumbnail_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  galleryMediaIds: jsonb("gallery_media_ids").$type<string[]>().notNull().default([]),
  externalUrl: varchar("external_url", { length: 1000 }),
  featured: boolean("featured").notNull().default(false),
  position: integer("position").notNull().default(0),
  status: contentStatus("status").notNull().default("DRAFT"),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...managedFields,
}, (table) => [index("portfolio_status_position_idx").on(table.status, table.position)]);

export const blogCategories = pgTable("blog_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const blogTags = pgTable("blog_tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const blogPosts = pgTable("blog_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 200 }).notNull().unique(),
  excerpt: text("excerpt").notNull().default(""),
  content: text("content").notNull().default(""),
  featuredMediaId: uuid("featured_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  authorId: uuid("author_id").references(() => adminUsers.id, { onDelete: "set null" }),
  categoryId: uuid("category_id").references(() => blogCategories.id, { onDelete: "set null" }),
  status: contentStatus("status").notNull().default("DRAFT"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  index("blog_posts_status_published_idx").on(table.status, table.publishedAt),
  index("blog_posts_category_idx").on(table.categoryId),
]);

export const blogPostTags = pgTable("blog_post_tags", {
  postId: uuid("post_id").notNull().references(() => blogPosts.id, { onDelete: "cascade" }),
  tagId: uuid("tag_id").notNull().references(() => blogTags.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.postId, table.tagId] }), index("blog_post_tags_tag_idx").on(table.tagId)]);

export const seoMetadata = pgTable("seo_metadata", {
  id: uuid("id").defaultRandom().primaryKey(),
  resourceType: varchar("resource_type", { length: 40 }).notNull(),
  resourceId: uuid("resource_id").notNull(),
  title: varchar("title", { length: 180 }),
  description: varchar("description", { length: 320 }),
  canonicalUrl: varchar("canonical_url", { length: 1000 }),
  robots: varchar("robots", { length: 120 }).notNull().default("index,follow"),
  openGraphMediaId: uuid("open_graph_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  uniqueIndex("seo_metadata_resource_idx").on(table.resourceType, table.resourceId),
  index("seo_metadata_deleted_idx").on(table.deletedAt),
]);

export const contactSubmissions = pgTable("contact_submissions", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  subject: varchar("subject", { length: 160 }).notNull(),
  message: text("message").notNull(),
  status: inquiryStatus("status").notNull().default("NEW"),
  isRead: boolean("is_read").notNull().default(false),
  internalNotes: text("internal_notes").notNull().default(""),
  ipHash: varchar("ip_hash", { length: 64 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("contact_submissions_created_idx").on(table.createdAt),
  index("contact_submissions_status_idx").on(table.status),
  index("contact_submissions_ip_created_idx").on(table.ipHash, table.createdAt),
]);

export const cityDistricts = pgTable("city_districts", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  industry: varchar("industry", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  symbol: varchar("symbol", { length: 12 }).notNull().default("01"),
  accent: varchar("accent", { length: 32 }).notNull().default("blue"),
  color: varchar("color", { length: 32 }).notNull().default("#3ca8e6"),
  imageMediaId: uuid("image_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  centerX: doublePrecision("center_x").notNull().default(0),
  centerZ: doublePrecision("center_z").notNull().default(0),
  width: doublePrecision("width").notNull().default(38),
  depth: doublePrecision("depth").notNull().default(34),
  position: integer("position").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  index("city_districts_active_pos_idx").on(table.isActive, table.position),
]);

export const cityRoads = pgTable("city_roads", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 140 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  displayName: varchar("display_name", { length: 160 }).notNull(),
  districtId: uuid("district_id").references(() => cityDistricts.id, { onDelete: "set null" }),
  roadType: varchar("road_type", { length: 32 }).notNull().default("avenue"),
  posX: doublePrecision("pos_x").notNull().default(0),
  posZ: doublePrecision("pos_z").notNull().default(0),
  width: doublePrecision("width").notNull().default(6),
  length: doublePrecision("length").notNull().default(40),
  rotation: doublePrecision("rotation").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  position: integer("position").notNull().default(0),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  index("city_roads_district_idx").on(table.districtId),
  index("city_roads_active_pos_idx").on(table.isActive, table.position),
]);

export const cityBuildingTemplates = pgTable("city_building_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  category: varchar("category", { length: 80 }).notNull().default("Commercial"),
  width: doublePrecision("width").notNull().default(8),
  depth: doublePrecision("depth").notNull().default(8),
  height: doublePrecision("height").notNull().default(12),
  floors: integer("floors").notNull().default(5),
  defaultColor: varchar("default_color", { length: 32 }).notNull().default("#3ca8e6"),
  facadeConfig: jsonb("facade_config").$type<Record<string, unknown>>().notNull().default({}),
  modelMediaId: uuid("model_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  previewMediaId: uuid("preview_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  isSystem: boolean("is_system").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  index("city_building_templates_active_idx").on(table.isActive),
]);

export const startupOwners = pgTable("startup_owners", {
  id: uuid("id").defaultRandom().primaryKey(),
  firebaseUid: varchar("firebase_uid", { length: 128 }).notNull().unique(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  displayName: varchar("display_name", { length: 160 }),
  companyRole: varchar("company_role", { length: 120 }).notNull().default("Founder"),
  status: startupOwnerStatus("status").notNull().default("ACTIVE"),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("startup_owners_status_idx").on(table.status),
]);

export const startupOwnerSessions = pgTable("startup_owner_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: uuid("owner_id").notNull().references(() => startupOwners.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("startup_owner_sessions_owner_idx").on(table.ownerId),
  index("startup_owner_sessions_expiry_idx").on(table.expiresAt),
]);

export const startups = pgTable("startups", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: uuid("owner_id").notNull().references(() => startupOwners.id, { onDelete: "restrict" }),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  name: varchar("name", { length: 180 }).notNull(),
  tagline: varchar("tagline", { length: 280 }).notNull(),
  description: text("description").notNull().default(""),
  industry: varchar("industry", { length: 120 }).notNull(),
  foundedYear: integer("founded_year"),
  founderInfo: text("founder_info").notNull().default(""),
  teamInfo: text("team_info").notNull().default(""),
  productsServices: jsonb("products_services").$type<string[]>().notNull().default([]),
  websiteUrl: varchar("website_url", { length: 1000 }),
  socialLinks: jsonb("social_links").$type<Array<{ label: string; href: string }>>().notNull().default([]),
  contactEmail: varchar("contact_email", { length: 320 }).notNull().default(""),
  logoMediaId: uuid("logo_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  coverMediaId: uuid("cover_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  applicationStatus: startupApplicationStatus("application_status").notNull().default("PENDING"),
  reviewNotes: text("review_notes").notNull().default(""),
  requestedDistrictSlug: varchar("requested_district_slug", { length: 120 }),
  requestedPlotNotes: text("requested_plot_notes").notNull().default(""),
  verified: boolean("verified").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(false),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  reviewedBy: uuid("reviewed_by").references(() => adminUsers.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  ...managedFields,
}, (table) => [
  index("startups_owner_idx").on(table.ownerId),
  index("startups_status_published_idx").on(table.applicationStatus, table.isPublished),
  index("startups_industry_idx").on(table.industry),
]);

export const cityPlots = pgTable("city_plots", {
  id: uuid("id").defaultRandom().primaryKey(),
  plotNumber: varchar("plot_number", { length: 64 }).notNull().unique(),
  districtId: uuid("district_id").notNull().references(() => cityDistricts.id, { onDelete: "restrict" }),
  roadId: uuid("road_id").references(() => cityRoads.id, { onDelete: "set null" }),
  posX: doublePrecision("pos_x").notNull().default(0),
  posZ: doublePrecision("pos_z").notNull().default(0),
  width: doublePrecision("width").notNull().default(12),
  depth: doublePrecision("depth").notNull().default(12),
  area: doublePrecision("area").notNull().default(144),
  rotation: doublePrecision("rotation").notNull().default(0),
  status: plotStatus("status").notNull().default("AVAILABLE"),
  assignedStartupId: uuid("assigned_startup_id").references(() => startups.id, { onDelete: "set null" }),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  index("city_plots_district_status_idx").on(table.districtId, table.status),
  index("city_plots_road_idx").on(table.roadId),
  uniqueIndex("city_plots_active_startup_idx").on(table.assignedStartupId)
    .where(sql`${table.assignedStartupId} IS NOT NULL AND ${table.deletedAt} IS NULL`),
]);

export const cityBuildings = pgTable("city_buildings", {
  id: uuid("id").defaultRandom().primaryKey(),
  plotId: uuid("plot_id").notNull().references(() => cityPlots.id, { onDelete: "restrict" }),
  startupId: uuid("startup_id").references(() => startups.id, { onDelete: "set null" }),
  templateId: uuid("template_id").notNull().references(() => cityBuildingTemplates.id, { onDelete: "restrict" }),
  nameboardText: varchar("nameboard_text", { length: 180 }).notNull().default(""),
  customColor: varchar("custom_color", { length: 32 }),
  logoMediaId: uuid("logo_media_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  customConfig: jsonb("custom_config").$type<Record<string, unknown>>().notNull().default({}),
  isPublished: boolean("is_published").notNull().default(false),
  createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
  updatedBy: uuid("updated_by").references(() => adminUsers.id, { onDelete: "set null" }),
  ...managedFields,
}, (table) => [
  uniqueIndex("city_buildings_active_plot_idx").on(table.plotId).where(sql`${table.deletedAt} IS NULL`),
  index("city_buildings_startup_idx").on(table.startupId),
  index("city_buildings_published_idx").on(table.isPublished),
]);

export const cityPlotHistory = pgTable("city_plot_history", {
  id: uuid("id").defaultRandom().primaryKey(),
  plotId: uuid("plot_id").notNull().references(() => cityPlots.id, { onDelete: "cascade" }),
  startupId: uuid("startup_id").references(() => startups.id, { onDelete: "set null" }),
  buildingId: uuid("building_id").references(() => cityBuildings.id, { onDelete: "set null" }),
  action: varchar("action", { length: 64 }).notNull(),
  previousStatus: varchar("previous_status", { length: 32 }),
  nextStatus: varchar("next_status", { length: 32 }),
  notes: text("notes").notNull().default(""),
  actorAdminId: uuid("actor_admin_id").references(() => adminUsers.id, { onDelete: "set null" }),
  actorOwnerId: uuid("actor_owner_id").references(() => startupOwners.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("city_plot_history_plot_created_idx").on(table.plotId, table.createdAt),
  index("city_plot_history_startup_idx").on(table.startupId),
]);

export const leads = pgTable("leads", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  email: varchar("email", { length: 320 }).notNull().default(""),
  category: varchar("category", { length: 120 }).notNull().default("General"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("leads_category_created_idx").on(table.category, table.createdAt),
  index("leads_created_idx").on(table.createdAt),
]);
