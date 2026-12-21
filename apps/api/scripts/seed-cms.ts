import { eq } from "drizzle-orm";
import {
  createDatabase,
  navigationItems,
  navigationMenus,
  portfolioProjects,
  products,
  seedAdminRbac,
  seedCityDefaults,
  services,
  websitePages,
  websiteSettings,
} from "@imperiial/database";
import { navigationItems as defaultNavigation, portfolioProjects as defaultProjects, products as defaultProducts, services as defaultServices } from "../../web/src/data/corporate-site";
import { pageCopy } from "../../web/src/data/page-copy";
import { siteConfig } from "../../web/src/config/site";

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be set before seeding CMS content.`);
  return value;
}

async function main() {
  const database = createDatabase(requiredEnvironment("DATABASE_URL"));
  await seedAdminRbac(database);
  await seedCityDefaults(database);
  const pages = ["home", "about", "services", "products", "portfolio", "contact", "blog"] as const;
  const pageRows = pages.map((slug) => {
    const content: Record<string, string> = slug === "home" || slug === "blog"
      ? {}
      : pageCopy[slug] as unknown as Record<string, string>;
    const title = slug === "home" ? "Home" : slug === "blog" ? "Blog" : content.title ?? "Website page";
    const description = slug === "home" ? pageCopy.home.heroDescription : slug === "blog" ? "Ideas and updates from Imperiial.tech." : content.description ?? "";
    return {
      title,
      slug,
      description,
      isSystem: true,
      status: "PUBLISHED" as const,
      sections: Object.keys(content).length ? [{ key: "copy", type: "rich_text", position: 0, enabled: true, content }] : [],
      publishedAt: new Date(),
    };
  });
  await database.insert(websitePages).values(pageRows).onConflictDoNothing({ target: websitePages.slug });

  const iconKeys = ["Code2", "Smartphone", "Layers", "Blocks", "Bot", "Cloud", "Palette", "Compass"];
  await database.insert(services).values(defaultServices.map((service, index) => ({
    name: service.title,
    slug: service.id,
    summary: service.summary,
    detail: service.detail,
    icon: iconKeys[index] ?? "Code2",
    position: index,
    status: "PUBLISHED" as const,
    publishedAt: new Date(),
  }))).onConflictDoNothing({ target: services.slug });

  await database.insert(products).values(defaultProducts.map((product, index) => ({
    name: product.name,
    slug: product.id,
    category: product.category,
    summary: product.summary,
    detail: product.detail ?? pageCopy.products.featuredDescription,
    features: product.features ?? [],
    technologies: product.technologies ?? [],
    websiteUrl: product.websiteUrl ?? null,
    ctaText: product.ctaText ?? `Visit ${product.name}`,
    position: index,
    status: "PUBLISHED" as const,
    publishedAt: new Date(),
  }))).onConflictDoNothing({ target: products.slug });

  await database.insert(portfolioProjects).values(defaultProjects.map((project, index) => ({
    name: project.title,
    slug: project.id,
    description: project.description,
    category: project.category,
    technologies: project.technologies,
    galleryMediaIds: [],
    featured: true,
    position: index,
    status: "PUBLISHED" as const,
    publishedAt: new Date(),
  }))).onConflictDoNothing({ target: portfolioProjects.slug });

  for (const key of ["header", "footer"] as const) {
    await database.insert(navigationMenus).values({ key, name: key === "header" ? "Header navigation" : "Footer navigation", status: "PUBLISHED" }).onConflictDoNothing({ target: navigationMenus.key });
    const [menu] = await database.select().from(navigationMenus).where(eq(navigationMenus.key, key)).limit(1);
    if (!menu) throw new Error(`Could not initialize the ${key} navigation menu.`);
    const existing = await database.select({ id: navigationItems.id }).from(navigationItems).where(eq(navigationItems.menuId, menu.id)).limit(1);
    if (!existing.length) {
      await database.insert(navigationItems).values(defaultNavigation.map((item, position) => ({
        menuId: menu.id,
        label: item.label,
        href: item.href,
        position,
        enabled: true,
        external: false,
      })));
    }
  }

  await database.insert(websiteSettings).values({
    key: "homepage",
    draftValue: { sections: [
      { key: "hero", enabled: true, position: 0, heading: `${pageCopy.home.heroTitle} ${pageCopy.home.heroAccent}`, description: pageCopy.home.heroDescription, primaryCtaText: "Explore services", primaryCtaLink: "/services", secondaryCtaText: "Contact us", secondaryCtaLink: "/contact", selectedIds: [] },
      { key: "about", enabled: true, position: 1, heading: pageCopy.home.aboutTitle, description: pageCopy.home.aboutBody, primaryCtaText: "Get to know us", primaryCtaLink: "/about", selectedIds: [] },
      { key: "services", enabled: true, position: 2, heading: "What we do", description: pageCopy.home.servicesDescription, primaryCtaText: "View all services", primaryCtaLink: "/services", selectedIds: [] },
      { key: "products", enabled: true, position: 3, heading: "Our products", description: pageCopy.home.productsDescription, primaryCtaText: "Explore products", primaryCtaLink: "/products", selectedIds: [] },
      { key: "startupHub", enabled: true, position: 5, heading: pageCopy.home.hubTitle, description: pageCopy.home.hubDescription, primaryCtaText: "Explore the Startup Hub", primaryCtaLink: "/startup-hub", selectedIds: [] },
      { key: "contactCta", enabled: true, position: 7, heading: "Let’s talk about what you want to build.", description: "Start with the idea, the people it serves and the challenge you want to work through.", primaryCtaText: "Start a conversation", primaryCtaLink: "/contact", selectedIds: [] },
    ] },
    publishedValue: { sections: [
      { key: "hero", enabled: true, position: 0, heading: `${pageCopy.home.heroTitle} ${pageCopy.home.heroAccent}`, description: pageCopy.home.heroDescription, primaryCtaText: "Explore services", primaryCtaLink: "/services", secondaryCtaText: "Contact us", secondaryCtaLink: "/contact", selectedIds: [] },
      { key: "about", enabled: true, position: 1, heading: pageCopy.home.aboutTitle, description: pageCopy.home.aboutBody, primaryCtaText: "Get to know us", primaryCtaLink: "/about", selectedIds: [] },
      { key: "services", enabled: true, position: 2, heading: "What we do", description: pageCopy.home.servicesDescription, primaryCtaText: "View all services", primaryCtaLink: "/services", selectedIds: [] },
      { key: "products", enabled: true, position: 3, heading: "Our products", description: pageCopy.home.productsDescription, primaryCtaText: "Explore products", primaryCtaLink: "/products", selectedIds: [] },
      { key: "startupHub", enabled: true, position: 5, heading: pageCopy.home.hubTitle, description: pageCopy.home.hubDescription, primaryCtaText: "Explore the Startup Hub", primaryCtaLink: "/startup-hub", selectedIds: [] },
      { key: "contactCta", enabled: true, position: 7, heading: "Let’s talk about what you want to build.", description: "Start with the idea, the people it serves and the challenge you want to work through.", primaryCtaText: "Start a conversation", primaryCtaLink: "/contact", selectedIds: [] },
    ] },
  }).onConflictDoNothing({ target: websiteSettings.key });

  await database.insert(websiteSettings).values({
    key: "site",
    draftValue: { footer: { description: siteConfig.footerDescription, columns: [], socialLinks: [] } },
    publishedValue: { footer: { description: siteConfig.footerDescription, columns: [], socialLinks: [] } },
  }).onConflictDoNothing({ target: websiteSettings.key });

  await database.insert(websiteSettings).values({
    key: "seo",
    draftValue: { title: "Imperiial.tech — Digital innovation", description: siteConfig.description, openGraphImageUrl: null, sitemapEnabled: true },
    publishedValue: { title: "Imperiial.tech — Digital innovation", description: siteConfig.description, openGraphImageUrl: null, sitemapEnabled: true },
  }).onConflictDoNothing({ target: websiteSettings.key });

  console.info("CMS defaults are ready. Existing records were preserved.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "CMS seeding failed.");
  process.exitCode = 1;
});
