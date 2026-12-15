import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContactCta } from "@/components/contact-cta";
import { MarkdownContent } from "@/components/markdown-content";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { PageIntro } from "@/components/page-intro";
import { cmsRobots, getPublicProduct } from "@/lib/public-cms";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getPublicProduct(slug);
  if (!product) return { title: "Product not found", robots: { index: false, follow: false } };
  return {
    title: product.seo?.title ?? product.name,
    description: product.seo?.description ?? product.summary,
    alternates: { canonical: product.seo?.canonicalUrl ?? `/products/${product.slug}` },
    robots: cmsRobots(product.seo?.robots),
    openGraph: product.seo?.openGraphImageUrl ? { images: [product.seo.openGraphImageUrl] } : undefined,
  };
}

export default async function ProductDetailPage({ params }: Props) {
  const { slug } = await params;
  const product = await getPublicProduct(slug);
  if (!product) notFound();
  const galleryUrls = product.galleryMediaUrls ?? [];
  return <>
    <PageIntro eyebrow={product.category} title={product.name} description={product.tagline || product.summary} aside={product.logoUrl ? <Image className="cms-product-logo" src={product.logoUrl} alt={`${product.name} logo`} width={96} height={96} unoptimized /> : undefined} />
    <PageFeaturedImage src={product.coverUrl} alt={product.name} />
    <section className="section-block"><div className="container cms-detail-content">
      <div>
        <p className="eyebrow">Product overview</p>
        {product.tagline && <p className="large-copy">{product.summary}</p>}
        <MarkdownContent content={product.detail} />
      </div>
      <aside className="cms-product-details">
        {product.features.length > 0 && <><h2>Features</h2><ul>{product.features.map((feature) => <li key={feature}>{feature}</li>)}</ul></>}
        {product.technologies.length > 0 && <><h2>Technologies</h2><ul className="tag-list">{product.technologies.map((technology) => <li key={technology}>{technology}</li>)}</ul></>}
        {product.websiteUrl ? <a className="text-link" href={product.websiteUrl} target="_blank" rel="noreferrer">{product.ctaText} <ArrowUpRight size={16} /></a> : <Link className="text-link" href="/contact">{product.ctaText} <ArrowUpRight size={16} /></Link>}
      </aside>
    </div></section>
    {galleryUrls.length > 0 && (
      <section className="section-block section-muted">
        <div className="container">
          <h2>Screenshots &amp; gallery</h2>
          <div className="cms-detail-gallery">
            {galleryUrls.map((url, index) => (
              <Image key={`${url}-${index}`} src={url} alt={`${product.name} screenshot ${index + 1}`} width={680} height={420} loading="lazy" unoptimized />
            ))}
          </div>
        </div>
      </section>
    )}
    <ContactCta eyebrow="Product collaboration" title={`Have a question about ${product.name}?`} />
  </>;
}
