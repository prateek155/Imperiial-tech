import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactCta } from "@/components/contact-cta";
import { MarkdownContent } from "@/components/markdown-content";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { PageIntro } from "@/components/page-intro";
import { cmsRobots, getPublicService } from "@/lib/public-cms";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const service = await getPublicService(slug);
  if (!service) return { title: "Service not found", robots: { index: false, follow: false } };
  return {
    title: service.seo?.title ?? service.name,
    description: service.seo?.description ?? service.summary,
    alternates: { canonical: service.seo?.canonicalUrl ?? `/services/${service.slug}` },
    robots: cmsRobots(service.seo?.robots),
    openGraph: service.seo?.openGraphImageUrl ? { images: [service.seo.openGraphImageUrl] } : undefined,
  };
}

export default async function ServiceDetailPage({ params }: Props) {
  const { slug } = await params;
  const service = await getPublicService(slug);
  if (!service) notFound();
  return <>
    <PageIntro eyebrow="Imperiial.tech service" title={service.name} description={service.summary} />
    <PageFeaturedImage src={service.featuredMediaUrl} alt={service.name} />
    <section className="section-block"><div className="container cms-detail-content">
      <div><p className="eyebrow">Service details</p><MarkdownContent content={service.detail} /></div>
      {(service.features?.length || service.technologies.length > 0) && (
        <aside className="cms-product-details">
          {service.features && service.features.length > 0 && (
            <>
              <h2>Features &amp; capabilities</h2>
              <ul>{service.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            </>
          )}
          {service.technologies.length > 0 && (
            <>
              <h2>Technologies</h2>
              <ul className="tag-list">{service.technologies.map((technology) => <li key={technology}>{technology}</li>)}</ul>
            </>
          )}
        </aside>
      )}
    </div></section>
    <ContactCta eyebrow="Discuss this service" title="Let’s find the right scope for your project." />
  </>;
}
