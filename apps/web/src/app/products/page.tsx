import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight, Boxes } from "lucide-react";
import { ActionLink } from "@/components/action-link";
import { ContactCta } from "@/components/contact-cta";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { ProductCard } from "@/components/product-card";
import { SectionHeading } from "@/components/section-heading";
import { cmsRobots, fallbackProducts, getPublicPage, getPublicProducts, publicPageCopy } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("products");
  return { title: page?.seo?.title ?? page?.title ?? "Products & Platforms", description: page?.seo?.description ?? page?.description ?? "Discover products and platforms being developed by Imperiial.tech, including MIGME.", alternates: { canonical: page?.seo?.canonicalUrl ?? "/products" }, robots: cmsRobots(page?.seo?.robots), openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined };
}

export default async function ProductsPage() {
  const [page, cmsProducts] = await Promise.all([getPublicPage("products"), getPublicProducts()]);
  const copy = publicPageCopy("products", page);
  const visibleProducts = cmsProducts.length ? cmsProducts.map((product) => ({ id: product.slug, cmsId: product.id, name: product.name, category: product.category, summary: product.summary, detail: product.detail, coverUrl: product.coverUrl, logoUrl: product.logoUrl, websiteUrl: product.websiteUrl, ctaText: product.ctaText, features: product.features, technologies: product.technologies })) : fallbackProducts();
  const featuredProduct = cmsProducts.find((product) => product.slug === "migme") ?? cmsProducts[0];

  return (
    <>
      <PageIntro eyebrow={copy.eyebrow} title={page?.title ?? copy.title} description={page?.description || copy.description} />
      <PageFeaturedImage src={page?.featuredImageUrl} alt={page?.title ?? copy.title} />
      <section className="section-block">
        <div className="container">
          <SectionHeading
            eyebrow="Product portfolio"
            title={<>A growing set of <span>digital ideas.</span></>}
            description={copy.platformDescription}
          />
          <div className="product-list">
            {visibleProducts.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </div>
      </section>
      <section className="section-block section-muted">
        <div className="container migme-feature">
          <div className="migme-art" aria-hidden="true">
            {featuredProduct?.coverUrl ? <Image className="migme-cover" src={featuredProduct.coverUrl} alt="" fill sizes="(max-width: 820px) 100vw, 50vw" unoptimized /> : <div className="migme-art-grid" />}
            <div className="migme-mark"><Boxes aria-hidden="true" size={28} strokeWidth={1.4} /></div>
            <span>PRODUCT / 01</span>
          </div>
          <div className="migme-copy">
            <p className="eyebrow">{copy.featuredEyebrow}</p>
            <h2>{featuredProduct?.name ?? copy.featuredTitle}</h2>
            <p className="large-copy">{featuredProduct?.detail || featuredProduct?.summary || copy.featuredDescription}</p>
            <a
              className="text-link"
              href={featuredProduct?.websiteUrl || "https://migme.in"}
              target="_blank"
              rel="noreferrer noopener"
            >
              {featuredProduct?.ctaText || "Visit migme.in"} <ArrowUpRight aria-hidden="true" size={16} />
            </a>
          </div>
        </div>
      </section>
      <section className="section-block">
        <div className="container platform-note">
          <div>
            <p className="eyebrow">Made to evolve</p>
            <h2>{copy.platformTitle}</h2>
            <p>{copy.platformDescription}</p>
          </div>
          <ActionLink href="/contact" variant="secondary">Discuss a product idea</ActionLink>
        </div>
      </section>
      <ContactCta eyebrow="Product collaboration" title="Have a product idea to explore?" />
    </>
  );
}
