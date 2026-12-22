import { cache } from "react";
import { pageCopy } from "@/data/page-copy";
import { navigationItems, products as staticProducts, services as staticServices } from "@/data/corporate-site";
import type { ProgramConfig, ProgramPublicResponse, ProgramSlug } from "@/lib/programs";
import type { Metadata } from "next";

const REVALIDATE_SECONDS = 60;
const MEMORY_FRESH_MS = 60_000;
const MEMORY_STALE_MS = 600_000;
const FETCH_TIMEOUT_MS = 2_200;
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

type CachedEntry = {
  value: unknown;
  freshUntil: number;
  staleUntil: number;
};

const responseCache = new Map<string, CachedEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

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

async function fetchPublicPath<T>(path: string): Promise<T | undefined> {
  if (!apiBase) return undefined;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${apiBase}${path}`, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: controller.signal,
    });
    if (!response.ok) return undefined;
    const payload = (await response.json()) as { success?: boolean; data?: T };
    if (payload.success && payload.data !== undefined && payload.data !== null) {
      const now = Date.now();
      responseCache.set(path, {
        value: payload.data,
        freshUntil: now + MEMORY_FRESH_MS,
        staleUntil: now + MEMORY_STALE_MS,
      });
      return payload.data;
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeoutId);
  }
}

function dedupedFetch<T>(path: string): Promise<T | undefined> {
  const existing = inFlightRequests.get(path);
  if (existing) return existing as Promise<T | undefined>;
  const pending = fetchPublicPath<T>(path).finally(() => {
    inFlightRequests.delete(path);
  });
  inFlightRequests.set(path, pending);
  return pending;
}

const getPublicData = cache(async function getPublicData<T>(path: string, fallback: T): Promise<T> {
  if (!apiBase) return fallback;
  const now = Date.now();
  const cached = responseCache.get(path);
  if (cached && now < cached.freshUntil) {
    return cached.value as T;
  }
  if (cached && now < cached.staleUntil) {
    void dedupedFetch<T>(path);
    return cached.value as T;
  }
  const fresh = await dedupedFetch<T>(path);
  if (fresh !== undefined) return fresh;
  return cached ? (cached.value as T) : fallback;
});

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

function fallbackAsCmsProduct(product: ReturnType<typeof fallbackProducts>[number]): CmsProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.id,
    tagline: product.summary,
    category: product.category,
    summary: product.summary,
    detail: product.detail ?? product.summary,
    logoMediaId: null,
    coverMediaId: null,
    logoUrl: product.logoUrl ?? null,
    coverUrl: product.coverUrl ?? null,
    features: product.features ?? [],
    technologies: product.technologies ?? [],
    websiteUrl: product.websiteUrl ?? null,
    ctaText: product.ctaText ?? "Visit product",
    featured: true,
    status: "PUBLISHED",
  };
}

export async function getPublicProducts(): Promise<CmsProduct[]> {
  const cmsList = await getPublicData<CmsProduct[]>("/public/content/products", []);
  const defaults = fallbackProducts();
  const defaultsBySlug = new Map(defaults.map((item) => [item.id, item]));

  const merged = cmsList.map((item) => {
    const key = item.slug.toLowerCase();
    const fallback = defaultsBySlug.get(key) ?? defaults.find((d) => d.name.toLowerCase() === item.name.toLowerCase());
    if (!fallback) return item;
    const hasLegacyCopy = item.summary.includes("will be shared as its details are ready");
    return {
      ...item,
      category: hasLegacyCopy ? fallback.category : item.category,
      summary: hasLegacyCopy ? fallback.summary : item.summary,
      detail: item.detail || fallback.detail || fallback.summary,
      websiteUrl: item.websiteUrl || fallback.websiteUrl || null,
      ctaText: item.websiteUrl ? item.ctaText : (fallback.ctaText || item.ctaText),
      features: item.features.length ? item.features : (fallback.features ?? []),
      technologies: item.technologies.length ? item.technologies : (fallback.technologies ?? []),
    };
  });

  for (const fallback of defaults) {
    const exists = merged.some(
      (item) => item.slug.toLowerCase() === fallback.id || item.name.toLowerCase() === fallback.name.toLowerCase(),
    );
    if (!exists) merged.push(fallbackAsCmsProduct(fallback));
  }

  return merged;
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

export async function getPublicProduct(slug: string) {
  const cmsItem = await getPublicData<CmsProduct | null>(`/public/content/products/${encodeURIComponent(slug)}`, null);
  const fallback = fallbackProducts().find((item) => item.id === slug.toLowerCase());
  if (!cmsItem) return fallback ? fallbackAsCmsProduct(fallback) : null;
  if (!fallback) return cmsItem;
  const hasLegacyCopy = cmsItem.summary.includes("will be shared as its details are ready");
  return {
    ...cmsItem,
    category: hasLegacyCopy ? fallback.category : cmsItem.category,
    summary: hasLegacyCopy ? fallback.summary : cmsItem.summary,
    detail: cmsItem.detail || fallback.detail || fallback.summary,
    websiteUrl: cmsItem.websiteUrl || fallback.websiteUrl || null,
    ctaText: cmsItem.websiteUrl ? cmsItem.ctaText : (fallback.ctaText || cmsItem.ctaText),
    features: cmsItem.features.length ? cmsItem.features : (fallback.features ?? []),
    technologies: cmsItem.technologies.length ? cmsItem.technologies : (fallback.technologies ?? []),
  };
}

export function getPublicPortfolioProject(slug: string) {
  return getPublicData<CmsPortfolioProject | null>(`/public/content/portfolio/${encodeURIComponent(slug)}`, null);
}

export async function getPublicPrograms(): Promise<ProgramConfig[]> {
  return getPublicData<ProgramConfig[]>("/public/programs", []);
}

export async function getPublicProgram(slug: ProgramSlug): Promise<ProgramPublicResponse | null> {
  if (!apiBase) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${apiBase}/public/programs/${encodeURIComponent(slug)}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { success?: boolean; data?: ProgramPublicResponse };
    return payload.success && payload.data ? payload.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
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

