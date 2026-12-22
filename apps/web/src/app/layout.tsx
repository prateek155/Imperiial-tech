import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { FreeHomepagePopup } from "@/components/free-homepage-popup";
import { ProgramFloatingButtons } from "@/components/program-floating-buttons";
import { siteConfig } from "@/config/site";
import {
  fallbackProducts,
  fallbackServices,
  getPublicProducts,
  getPublicPrograms,
  getPublicServices,
  getPublicSiteBundle,
  publicNavigation,
  safeCmsHref,
} from "@/lib/public-cms";

export async function generateMetadata(): Promise<Metadata> {
  const bundle = await getPublicSiteBundle();
  const title = typeof bundle.seo.title === "string" ? bundle.seo.title : "Imperiial.tech — Digital innovation";
  const description = typeof bundle.seo.description === "string" ? bundle.seo.description : siteConfig.description;
  const image = typeof bundle.seo.openGraphImageUrl === "string" ? bundle.seo.openGraphImageUrl : undefined;
  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: title, template: "%s | Imperiial.tech" },
    description,
    alternates: { canonical: "/" },
    openGraph: { type: "website", title, description, siteName: siteConfig.name, url: "/", images: image ? [image] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icon.png", type: "image/png" },
        { url: "/brand/icon-light.png", media: "(prefers-color-scheme: light)", type: "image/png" },
        { url: "/brand/icon-dark.png", media: "(prefers-color-scheme: dark)", type: "image/png" },
      ],
      apple: "/apple-icon.png",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
  themeColor: "#080D18",
};

const structuredData = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteConfig.name,
    url: siteConfig.url,
    logo: `${siteConfig.url}/brand/logo-light.png`,
    email: siteConfig.email,
    description: siteConfig.description,
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteConfig.name,
    url: siteConfig.url,
    description: siteConfig.description,
  },
]).replace(/</g, "\\u003c");

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [bundle, cmsServices, cmsProducts, publicPrograms] = await Promise.all([
    getPublicSiteBundle(),
    getPublicServices(),
    getPublicProducts(),
    getPublicPrograms(),
  ]);
  const footer = bundle.site.footer && typeof bundle.site.footer === "object" ? bundle.site.footer as Record<string, unknown> : {};
  const socialLinks = Array.isArray(footer.socialLinks)
    ? footer.socialLinks.filter((link): link is { label: string; href: string } => typeof link === "object" && link !== null && "label" in link && "href" in link && typeof link.label === "string" && typeof link.href === "string" && link.href.startsWith("https://"))
    : siteConfig.socialLinks;
  const footerDescription = typeof footer.description === "string" && footer.description ? footer.description : siteConfig.footerDescription;
  const footerColumns = Array.isArray(footer.columns)
    ? footer.columns.filter((column): column is { title: string; itemIds: string[] } => typeof column === "object" && column !== null && "title" in column && typeof column.title === "string" && "itemIds" in column && Array.isArray(column.itemIds) && column.itemIds.every((id: unknown) => typeof id === "string"))
    : [];
  const fallbackServiceList = fallbackServices();
  const fallbackProductList = fallbackProducts();

  const headerServices = cmsServices.length
    ? cmsServices.map((service) => ({
        id: service.id,
        name: service.name,
        summary: service.summary,
        href: `/services/${service.slug}`,
      }))
    : fallbackServiceList.map((service) => ({
        id: service.id,
        name: service.title,
        summary: service.summary,
        href: `/services#${service.id}`,
      }));

  const headerProducts = cmsProducts.length
    ? cmsProducts.map((product) => {
        const externalUrl = safeCmsHref(product.websiteUrl);
        const isExternal = Boolean(externalUrl && externalUrl.startsWith("https://"));
        return {
          id: product.id,
          name: product.name,
          summary: product.tagline || product.summary,
          category: product.category,
          href: externalUrl ?? `/products/${product.slug}`,
          external: isExternal,
          ctaText: product.ctaText || (isExternal ? "Open product" : "View product"),
        };
      })
    : fallbackProductList.map((product) => {
        const externalUrl = safeCmsHref(product.websiteUrl);
        const isExternal = Boolean(externalUrl && externalUrl.startsWith("https://"));
        return {
          id: product.id,
          name: product.name,
          summary: product.summary,
          category: product.category,
          href: externalUrl ?? `/products#${product.id}`,
          external: isExternal,
          ctaText: product.ctaText || "Explore product",
        };
      });

  const serviceLinks = (cmsServices.length ? cmsServices : fallbackServiceList).map((service) => ({ id: service.id, name: "name" in service ? service.name : service.title, slug: "slug" in service ? service.slug : service.id }));
  const productLinks = (cmsProducts.length ? cmsProducts : fallbackProductList).map((product) => ({
    id: product.id,
    name: product.name,
    slug: "slug" in product && typeof product.slug === "string" ? product.slug : product.id,
    websiteUrl: safeCmsHref(product.websiteUrl),
  }));
  const apiOrigin = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/api\/v1\/?$/, "");
  return (
    <html lang="en">
      <head>
        {apiOrigin ? <link rel="preconnect" href={apiOrigin} crossOrigin="anonymous" /> : null}
        {apiOrigin ? <link rel="dns-prefetch" href={apiOrigin} /> : null}
      </head>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <SiteHeader
          items={publicNavigation(bundle, "header")}
          services={headerServices}
          products={headerProducts}
          programs={publicPrograms}
        />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <SiteFooter navigation={publicNavigation(bundle, "footer")} footerColumns={footerColumns} serviceLinks={serviceLinks} productLinks={productLinks} footerDescription={footerDescription} socialLinks={socialLinks} />
        <FreeHomepagePopup services={serviceLinks.map((service) => ({ id: service.id, name: service.name }))} />
        <ProgramFloatingButtons initialPrograms={publicPrograms} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredData }}
        />
      </body>
    </html>
  );
}
