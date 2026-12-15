import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { siteConfig } from "@/config/site";
import { fallbackProducts, fallbackServices, getPublicProducts, getPublicServices, getPublicSiteBundle, publicNavigation } from "@/lib/public-cms";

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
  const [bundle, cmsServices, cmsProducts] = await Promise.all([getPublicSiteBundle(), getPublicServices(), getPublicProducts()]);
  const footer = bundle.site.footer && typeof bundle.site.footer === "object" ? bundle.site.footer as Record<string, unknown> : {};
  const socialLinks = Array.isArray(footer.socialLinks)
    ? footer.socialLinks.filter((link): link is { label: string; href: string } => typeof link === "object" && link !== null && "label" in link && "href" in link && typeof link.label === "string" && typeof link.href === "string" && link.href.startsWith("https://"))
    : siteConfig.socialLinks;
  const footerDescription = typeof footer.description === "string" && footer.description ? footer.description : siteConfig.footerDescription;
  const footerColumns = Array.isArray(footer.columns)
    ? footer.columns.filter((column): column is { title: string; itemIds: string[] } => typeof column === "object" && column !== null && "title" in column && typeof column.title === "string" && "itemIds" in column && Array.isArray(column.itemIds) && column.itemIds.every((id: unknown) => typeof id === "string"))
    : [];
  const serviceLinks = (cmsServices.length ? cmsServices : fallbackServices()).map((service) => ({ id: service.id, name: "name" in service ? service.name : service.title, slug: "slug" in service ? service.slug : service.id }));
  const productLinks = (cmsProducts.length ? cmsProducts : fallbackProducts()).map((product) => ({
    id: product.id,
    name: product.name,
    slug: "slug" in product && typeof product.slug === "string" ? product.slug : product.id,
  }));
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <SiteHeader items={publicNavigation(bundle, "header")} />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <SiteFooter navigation={publicNavigation(bundle, "footer")} footerColumns={footerColumns} serviceLinks={serviceLinks} productLinks={productLinks} footerDescription={footerDescription} socialLinks={socialLinks} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredData }}
        />
      </body>
    </html>
  );
}
