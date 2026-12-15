import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { getPublicSiteBundle } from "@/lib/public-cms";

export const revalidate = 60;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const bundle = await getPublicSiteBundle();
  const sitemapEnabled = bundle.seo.sitemapEnabled !== false;
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] },
    sitemap: sitemapEnabled ? new URL("/sitemap.xml", siteConfig.url).toString() : undefined,
    host: siteConfig.url,
  };
}
