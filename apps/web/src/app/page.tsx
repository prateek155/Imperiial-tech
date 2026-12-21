import type { Metadata } from "next";
import { HomeExperience, type HomeProductItem, type HomeServiceItem } from "@/components/home-experience";
import { pageCopy } from "@/data/page-copy";
import {
  cmsRobots,
  fallbackProducts,
  fallbackServices,
  getPublicPage,
  getPublicProducts,
  getPublicServices,
  getPublicSiteBundle,
  publicPageCopy,
  safeCmsHref,
} from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const [page, bundle] = await Promise.all([getPublicPage("home"), getPublicSiteBundle()]);
  return {
    title: page?.seo?.title ?? page?.title ?? "Digital products and technology",
    description:
      page?.seo?.description ??
      page?.description ??
      (typeof bundle.seo.description === "string"
        ? bundle.seo.description
        : "Imperiial.tech builds digital products, platforms and technology solutions for businesses and startups."),
    alternates: { canonical: page?.seo?.canonicalUrl ?? "/" },
    robots: cmsRobots(page?.seo?.robots),
    openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined,
  };
}

function classifyServiceGroup(slug: string, title: string): "build" | "ai" | "design" {
  const value = `${slug} ${title}`.toLowerCase();
  if (value.includes("ai") || value.includes("cloud") || value.includes("backend")) return "ai";
  if (value.includes("ui") || value.includes("ux") || value.includes("design") || value.includes("consult")) return "design";
  return "build";
}

export default async function HomePage() {
  const [page, bundle, cmsServices, cmsProducts] = await Promise.all([
    getPublicPage("home"),
    getPublicSiteBundle(),
    getPublicServices(),
    getPublicProducts(),
  ]);

  const copy = publicPageCopy("home", page);
  const sections = bundle.homepage.sections ?? [];
  const sectionFor = (key: string) => {
    const found = sections.find((item) => item.key === key);
    if (!found) return undefined;
    return {
      heading: found.heading || undefined,
      description: found.description || undefined,
      primaryCtaText: found.primaryCtaText || undefined,
      primaryCtaLink: found.primaryCtaLink || undefined,
      secondaryCtaText: found.secondaryCtaText || undefined,
      secondaryCtaLink: found.secondaryCtaLink || undefined,
      enabled: found.enabled,
    };
  };

  const defaults = fallbackServices();
  const allServices: Array<HomeServiceItem & { cmsId?: string }> = cmsServices.length
    ? cmsServices.map((service) => ({
        id: service.slug,
        cmsId: service.id,
        title: service.name,
        summary: service.summary,
        detail: service.detail,
        href: `/services/${service.slug}`,
        technologies: service.technologies,
        filterGroup: classifyServiceGroup(service.slug, service.name),
      }))
    : defaults.map((service) => ({
        id: service.id,
        title: service.title,
        summary: service.summary,
        detail: service.detail,
        href: `/services#${service.id}`,
        technologies: service.technologies ?? [],
        filterGroup: classifyServiceGroup(service.id, service.title),
      }));

  const fallbackProductList = fallbackProducts();
  const allProducts: Array<HomeProductItem & { cmsId?: string }> = cmsProducts.length
    ? cmsProducts.map((product) => {
        const ext = safeCmsHref(product.websiteUrl);
        const external = Boolean(ext && ext.startsWith("https://"));
        return {
          id: product.slug,
          cmsId: product.id,
          name: product.name,
          category: product.category,
          summary: product.tagline || product.summary,
          detail: product.detail,
          href: ext ?? `/products/${product.slug}`,
          external,
          ctaText: product.ctaText || (external ? "Open product" : "Explore product"),
          features: product.features,
        };
      })
    : fallbackProductList.map((product) => {
        const ext = safeCmsHref(product.websiteUrl);
        const external = Boolean(ext && ext.startsWith("https://"));
        return {
          id: product.id,
          name: product.name,
          category: product.category,
          summary: product.summary,
          detail: product.detail,
          href: ext ?? `/products#${product.id}`,
          external,
          ctaText: product.ctaText || "Explore product",
          features: product.features ?? [],
        };
      });

  const servicesSectionMeta = sections.find((item) => item.key === "services");
  const productsSectionMeta = sections.find((item) => item.key === "products");

  const displayedServices = servicesSectionMeta?.selectedIds.length
    ? servicesSectionMeta.selectedIds
        .map((id) => allServices.find((item) => item.cmsId === id || item.id === id))
        .filter((item): item is (typeof allServices)[number] => Boolean(item))
    : allServices;

  const displayedProducts = productsSectionMeta?.selectedIds.length
    ? productsSectionMeta.selectedIds
        .map((id) => allProducts.find((item) => item.cmsId === id || item.id === id))
        .filter((item): item is (typeof allProducts)[number] => Boolean(item))
    : allProducts;

  return (
    <HomeExperience
      hero={sectionFor("hero")}
      about={sectionFor("about")}
      servicesSection={sectionFor("services")}
      productsSection={sectionFor("products")}
      startupSection={sectionFor("startupHub")}
      contactCtaSection={sectionFor("contactCta")}
      heroHeadingTitle={copy.heroTitle}
      heroHeadingAccent={copy.heroAccent}
      heroDescription={copy.heroDescription}
      aboutTitle={copy.aboutTitle}
      aboutBody={copy.aboutBody}
      services={displayedServices}
      products={displayedProducts}
      hubTitle={copy.hubTitle}
      hubDescription={pageCopy.home.hubDescription}
    />
  );
}
