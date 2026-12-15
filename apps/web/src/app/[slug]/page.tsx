import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarkdownContent } from "@/components/markdown-content";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { cmsRobots, getPublicPage, getPublicProducts, getPublicServices, safeCmsHref, type CmsSection } from "@/lib/public-cms";

export const revalidate = 60;

type ManagedPageProps = { params: Promise<{ slug: string }> };

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function Section({ section }: { section: CmsSection }) {
  const content = section.content;
  const heading = text(content.heading || content.title);
  const description = text(content.description);
  const body = text(content.markdown || content.body || content.text || content.content);
  const imageUrl = safeCmsHref(content.imageUrl || content.src);
  const imageAlt = text(content.imageAlt || content.alt);
  const ctaText = text(content.ctaText || content.buttonText);
  const ctaHref = safeCmsHref(content.ctaLink || content.buttonLink);

  if (section.type === "image") {
    if (!imageUrl) return null;
    return <section className="section-block cms-public-image-section"><div className="container cms-public-image"><Image src={imageUrl} alt={imageAlt} fill sizes="100vw" unoptimized /></div>{description && <p className="container cms-public-caption">{description}</p>}</section>;
  }

  if (section.type === "service_grid" || section.type === "product_grid") {
    const rows = Array.isArray(content.items) ? content.items : [];
    return <section className="section-block section-muted"><div className="container">
      {heading && <h2>{heading}</h2>}{description && <p className="cms-public-description">{description}</p>}
      {rows.length > 0 ? <div className="cms-public-list">{rows.map((value, index) => {
        const item = typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
        const title = text(item.title || item.name);
        const href = safeCmsHref(item.href || item.url);
        return <article className="cms-public-list-item" key={`${title}-${index}`}><h3>{title || "Website content"}</h3><p>{text(item.description || item.summary)}</p>{href && <Link className="text-link" href={href}>Learn more <span aria-hidden="true">↗</span></Link>}</article>;
      })}</div> : <p className="cms-public-empty">Published {section.type === "service_grid" ? "services" : "products"} will appear here.</p>}
    </div></section>;
  }

  return <section className={`section-block ${section.position % 2 ? "section-muted" : ""}`}>
    <div className="container cms-public-section">
      <div>{heading && <h2>{heading}</h2>}{description && <p className="cms-public-description">{description}</p>}{body && <MarkdownContent content={body} />}{ctaText && ctaHref && <Link className="text-link cms-public-cta" href={ctaHref}>{ctaText} <span aria-hidden="true">↗</span></Link>}</div>
      {imageUrl && <div className="cms-public-inline-image"><Image src={imageUrl} alt={imageAlt} fill sizes="(max-width: 820px) 100vw, 50vw" unoptimized /></div>}
    </div>
  </section>;
}

export async function generateMetadata({ params }: ManagedPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicPage(slug);
  if (!page) return { title: "Page not found", robots: { index: false, follow: false } };
  return {
    title: page.seo?.title ?? page.title,
    description: page.seo?.description ?? page.description,
    alternates: { canonical: page.seo?.canonicalUrl ?? `/${page.slug}` },
    robots: cmsRobots(page.seo?.robots),
    openGraph: page.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined,
  };
}

export default async function ManagedPage({ params }: ManagedPageProps) {
  const { slug } = await params;
  const [page, services, products] = await Promise.all([getPublicPage(slug), getPublicServices(), getPublicProducts()]);
  if (!page) notFound();

  const sections = [...page.sections].filter((section) => section.enabled).sort((a, b) => a.position - b.position);
  const hydratedSections = sections.map((section) => {
    if (section.type !== "service_grid" && section.type !== "product_grid") return section;
    const content = { ...section.content };
    const selected = Array.isArray(content.selectedIds) ? content.selectedIds.filter((value): value is string => typeof value === "string") : [];
    const collection = section.type === "service_grid" ? services : products;
    const items = selected.length
      ? selected.map((id) => collection.find((item) => item.id === id || item.slug === id)).filter(Boolean)
      : collection;
    return { ...section, content: { ...content, items: items.map((item) => ({ title: item!.name, description: item!.summary, href: `/${section.type === "service_grid" ? "services" : "products"}#${item!.slug}` })) } };
  });

  return <>
    <PageIntro eyebrow="Website page" title={page.title} description={page.description} />
    <PageFeaturedImage src={page.featuredImageUrl} alt={page.title} />
    {hydratedSections.map((section) => <Section section={section} key={section.key} />)}
  </>;
}
