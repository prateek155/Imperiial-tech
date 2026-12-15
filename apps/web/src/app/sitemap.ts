import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { corporateRoutes } from "@/data/corporate-site";
import { getPublicSitemapEntries } from "@/lib/public-cms";
import { STARTUP_DISTRICTS } from "@imperiial/types";

export const revalidate = 60;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cmsEntries = await getPublicSitemapEntries();
  const staticEntries: MetadataRoute.Sitemap = corporateRoutes.map((route) => ({
    url: new URL(route.path, siteConfig.url).toString(),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
  staticEntries.push(
    { url: new URL("/startup-hub/explore", siteConfig.url).toString(), changeFrequency: "monthly", priority: 0.5 },
    { url: new URL("/startup-hub/startups", siteConfig.url).toString(), changeFrequency: "weekly", priority: 0.5 },
    ...STARTUP_DISTRICTS.map(({ slug }) => ({
      url: new URL(`/startup-hub/district/${slug}`, siteConfig.url).toString(),
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  );
  const known = new Set(staticEntries.map((entry) => entry.url));
  return [...staticEntries, ...cmsEntries.flatMap((entry) => {
    const url = new URL(entry.path, siteConfig.url).toString();
    if (known.has(url)) return [];
    known.add(url);
    return [{ url, lastModified: entry.updatedAt ? new Date(entry.updatedAt) : undefined, changeFrequency: "monthly" as const, priority: 0.55 }];
  })];
}
