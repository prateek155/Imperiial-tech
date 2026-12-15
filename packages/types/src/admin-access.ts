export const ADMIN_ROLE_KEYS = [
  "SUPER_ADMIN",
  "WEBSITE_ADMIN",
  "STARTUP_MODERATOR",
  "CITY_MANAGER",
  "CONTENT_MANAGER",
  "ANALYST",
] as const;

export type AdminRoleKey = (typeof ADMIN_ROLE_KEYS)[number];

export const ADMIN_PERMISSION_KEYS = [
  "dashboard.read",
  "website.read",
  "website.manage",
  "website.update",
  "pages.read",
  "pages.manage",
  "pages.create",
  "pages.update",
  "pages.delete",
  "pages.publish",
  "services.read",
  "services.manage",
  "products.read",
  "products.manage",
  "portfolio.read",
  "portfolio.manage",
  "startups.read",
  "startups.manage",
  "verification.read",
  "verification.review",
  "city.read",
  "city.manage",
  "admin.users.read",
  "admin.users.manage",
  "admin.roles.read",
  "admin.roles.manage",
  "media.read",
  "media.manage",
  "navigation.manage",
  "seo.manage",
  "analytics.read",
  "blog.read",
  "blog.manage",
  "inquiries.read",
  "inquiries.manage",
  "settings.read",
  "settings.manage",
  "audit.read",
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSION_KEYS)[number];

export const ADMIN_ROLE_DEFINITIONS: ReadonlyArray<{
  key: AdminRoleKey;
  name: string;
  description: string;
  permissions: ReadonlyArray<AdminPermissionKey>;
}> = [
  {
    key: "SUPER_ADMIN",
    name: "Super Admin",
    description: "Full platform access, including administrator and role management.",
    permissions: ADMIN_PERMISSION_KEYS,
  },
  {
    key: "WEBSITE_ADMIN",
    name: "Website Admin",
    description: "Manage website pages, services, products, and portfolio content.",
    permissions: [
      "dashboard.read", "website.read", "website.manage", "pages.read", "pages.manage",
      "website.update", "pages.create", "pages.update", "pages.delete", "pages.publish",
      "services.read", "services.manage", "products.read", "products.manage",
      "portfolio.read", "portfolio.manage", "media.read", "media.manage",
      "navigation.manage", "seo.manage", "inquiries.read", "inquiries.manage",
    ],
  },
  {
    key: "STARTUP_MODERATOR",
    name: "Startup Moderator",
    description: "Manage startup applications, profiles, and verification requests.",
    permissions: [
      "dashboard.read", "startups.read", "startups.manage", "verification.read",
      "verification.review",
    ],
  },
  {
    key: "CITY_MANAGER",
    name: "City Manager",
    description: "Manage city districts, roads, plots, and building allocation.",
    permissions: ["dashboard.read", "city.read", "city.manage", "startups.read", "media.read"],
  },
  {
    key: "CONTENT_MANAGER",
    name: "Content Manager",
    description: "Manage website content and blog posts.",
    permissions: [
      "dashboard.read", "website.read", "pages.read", "pages.manage", "services.read",
      "services.manage", "products.read", "products.manage", "portfolio.read",
      "portfolio.manage", "blog.read", "blog.manage", "media.read", "media.manage",
      "pages.create", "pages.update", "pages.delete", "pages.publish",
    ],
  },
  {
    key: "ANALYST",
    name: "Analyst",
    description: "Read-only access to dashboards, analytics, and reports.",
    permissions: ["dashboard.read", "analytics.read", "website.read", "startups.read", "city.read"],
  },
];

export const ADMIN_PERMISSION_DEFINITIONS: ReadonlyArray<{
  key: AdminPermissionKey;
  module: string;
  action: string;
  description: string;
}> = [
  ["dashboard.read", "dashboard", "read", "View the admin dashboard."],
  ["website.read", "website", "read", "View website management areas."],
  ["website.manage", "website", "manage", "Manage website-wide content."],
  ["website.update", "website", "update", "Update site-wide website content and settings."],
  ["pages.read", "pages", "read", "View website pages."],
  ["pages.manage", "pages", "manage", "Manage website pages."],
  ["pages.create", "pages", "create", "Create website pages."],
  ["pages.update", "pages", "update", "Edit website pages."],
  ["pages.delete", "pages", "delete", "Delete eligible website pages."],
  ["pages.publish", "pages", "publish", "Publish or unpublish website pages."],
  ["services.read", "services", "read", "View services."],
  ["services.manage", "services", "manage", "Manage services."],
  ["products.read", "products", "read", "View products."],
  ["products.manage", "products", "manage", "Manage products."],
  ["portfolio.read", "portfolio", "read", "View portfolio entries."],
  ["portfolio.manage", "portfolio", "manage", "Manage portfolio entries."],
  ["startups.read", "startups", "read", "View startup profiles and applications."],
  ["startups.manage", "startups", "manage", "Manage startup profiles and applications."],
  ["verification.read", "verification", "read", "View verification requests."],
  ["verification.review", "verification", "review", "Review startup verification requests."],
  ["city.read", "city", "read", "View city districts and allocation."],
  ["city.manage", "city", "manage", "Manage city districts and allocation."],
  ["admin.users.read", "admin-users", "read", "View administrator accounts."],
  ["admin.users.manage", "admin-users", "manage", "Manage administrator accounts."],
  ["admin.roles.read", "admin-roles", "read", "View roles and permissions."],
  ["admin.roles.manage", "admin-roles", "manage", "Manage roles and permissions."],
  ["media.read", "media", "read", "View the media library."],
  ["media.manage", "media", "manage", "Manage media library assets."],
  ["navigation.manage", "navigation", "manage", "Manage website navigation and footer links."],
  ["seo.manage", "seo", "manage", "Manage site-wide and page-level SEO metadata."],
  ["analytics.read", "analytics", "read", "View analytics and reports."],
  ["blog.read", "blog", "read", "View blog posts."],
  ["blog.manage", "blog", "manage", "Manage blog posts."],
  ["inquiries.read", "inquiries", "read", "View contact inquiries."],
  ["inquiries.manage", "inquiries", "manage", "Manage contact inquiries."],
  ["settings.read", "settings", "read", "View platform settings."],
  ["settings.manage", "settings", "manage", "Manage platform settings."],
  ["audit.read", "audit", "read", "View admin audit logs."],
].map(([key, module, action, description]) => ({
  key: key as AdminPermissionKey,
  module: module as string,
  action: action as string,
  description: description as string,
}));
