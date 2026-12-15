import { pageCopy } from "@/data/page-copy";
import { navigationItems, products as staticProducts, services as staticServices } from "@/data/corporate-site";
import type { Metadata } from "next";

const REVALIDATE_SECONDS = 60;
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export type CmsSection = {
  key: string;
  type: string;
  position: number;
  enabled: boolean;
  content: Record<string, unknown>;
};

export type CmsPage = {
  id: string;
  title: string;
  slug: string;
  description: string;
  sections: CmsSection[];
  featuredImageUrl: string | null;
  status: "PUBLISHED";
  seo: { title: string | null; description: string | null; canonicalUrl: string | null; robots: string; openGraphImageUrl?: string | null } | null;
};

export type CmsService = {
  id: string;
  name: string;
  slug: string;
  summary: string;
  detail: string;
  icon: string;
  features?: string[];
  technologies: string[];
  featured?: boolean;
  featuredMediaId: string | null;
  featuredMediaUrl?: string | null;
  seo?: CmsPage["seo"];
  status: string;
};

export type CmsProduct = {
  id: string;
  name: string;
  slug: string;
  tagline?: string;
  category: string;
  summary: string;
  detail: string;
  logoMediaId: string | null;
  coverMediaId: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
  galleryMediaUrls?: string[];
  seo?: CmsPage["seo"];
  features: string[];
  technologies: string[];
  websiteUrl: string | null;
  ctaText: string;
  featured?: boolean;
  status: string;
};

export type CmsPortfolioProject = {
  id: string;
  cmsId?: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  technologies: string[];
  thumbnailMediaId: string | null;
  thumbnailUrl?: string | null;
  galleryMediaUrls?: string[];
  seo?: CmsPage["seo"];
  galleryMediaIds: string[];
  externalUrl: string | null;
  featured: boolean;
  status: string;
};

export type CmsBlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featuredMediaId: string | null;
  featuredImageUrl: string | null;
  author: string;
  category: { name: string; slug: string } | null;
  tags: Array<{ name: string; slug: string }>;
  publishedAt: string | null;
  seo: { title: string | null; description: string | null; canonicalUrl: string | null; robots: string; openGraphImageUrl?: string | null } | null;
};

export type HomepageSettings = {
  sections: Array<{
    key: string;
    enabled: boolean;
    position: number;
    heading: string;
    description: string;
    imageUrl?: string | null;
    primaryCtaText: string;
    primaryCtaLink: string;
    secondaryCtaText: string;
    secondaryCtaLink: string;
    selectedIds: string[];
  }>;
};

export type PublicSiteBundle = {
  site: Record<string, unknown>;
  seo: Record<string, unknown>;
  homepage: HomepageSettings;
  navigation: {
    header: Array<{ id: string; label: string; href: string; external: boolean }>;
    footer: Array<{ id: string; label: string; href: string; external: boolean }>;
  };
};

async function getPublicData<T>(path: string, fallback: T): Promise<T> {
  if (!apiBase) return fallback;
  try {
    const response = await fetch(`${apiBase}${path}`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!response.ok) return fallback;
    const payload = await response.json() as { success?: boolean; data?: T };
    return payload.success && payload.data !== undefined && payload.data !== null ? payload.data : fallback;
  } catch {
    return fallback;
  }
}

const emptyBundle: PublicSiteBundle = {
  site: {},
  seo: {},
  homepage: { sections: [] },
  navigation: { header: [], footer: [] },
};

export function getPublicSiteBundle() {
  return getPublicData<PublicSiteBundle>("/public/site", emptyBundle);
}

export function getPublicPage(slug: string) {
  return getPublicData<CmsPage | null>(`/public/pages/${encodeURIComponent(slug)}`, null);
}

export function getPublicServices() {
  return getPublicData<CmsService[]>("/public/content/services", []);
}

export function getPublicProducts() {
  return getPublicData<CmsProduct[]>("/public/content/products", []);
}

export function getPublicPortfolio() {
  return getPublicData<CmsPortfolioProject[]>("/public/content/portfolio", []);
}

export function getPublicBlogPosts() {
  return getPublicData<CmsBlogPost[]>("/public/content/blog", []);
}

export function getPublicBlogPost(slug: string) {
  return getPublicData<CmsBlogPost | null>(`/public/blog/${encodeURIComponent(slug)}`, null);
}

export function getPublicService(slug: string) {
  return getPublicData<CmsService | null>(`/public/content/services/${encodeURIComponent(slug)}`, null);
}

export function getPublicProduct(slug: string) {
  return getPublicData<CmsProduct | null>(`/public/content/products/${encodeURIComponent(slug)}`, null);
}

export function getPublicPortfolioProject(slug: string) {
  return getPublicData<CmsPortfolioProject | null>(`/public/content/portfolio/${encodeURIComponent(slug)}`, null);
}

export function cmsRobots(value: string | null | undefined): Metadata["robots"] {
  if (!value?.startsWith("noindex")) return undefined;
  return { index: false, follow: !value.endsWith("nofollow") };
}

export function getPublicSitemapEntries() {
  return getPublicData<Array<{ path: string; updatedAt?: string }>>("/public/seo/sitemap", []);
}

export function sectionByKey(page: CmsPage | null, key: string): Record<string, unknown> | undefined {
  return page?.sections.find((section) => section.key === key && section.enabled)?.content;
}

export function publicNavigation(bundle: PublicSiteBundle, currentPath: "header" | "footer") {
  const managed = bundle.navigation[currentPath];
  const source = managed.length ? managed : navigationItems;
  return source.filter((item) => item.href.replace(/\/$/, "") !== "/portfolio");
}

export function safeCmsHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const href = value.trim();
  if (!href) return null;
  if (href.startsWith("/") && !href.startsWith("//") && !/[\u0000-\u001f]/.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" && !url.username && !url.password ? href : null;
  } catch {
    return null;
  }
}

export function fallbackServices() {
  return staticServices;
}

export function fallbackProducts() {
  return staticProducts;
}

export function publicPageCopy<K extends keyof typeof pageCopy>(slug: K, page: CmsPage | null): (typeof pageCopy)[K] {
  if (!page) return pageCopy[slug];
  const base: Record<string, unknown> = { ...pageCopy[slug] };
  for (const section of page.sections.filter((item) => item.enabled)) {
    for (const [key, value] of Object.entries(section.content)) {
      if (typeof value === "string" && key in base) base[key] = value;
    }
  }
  return base as (typeof pageCopy)[K];
}

