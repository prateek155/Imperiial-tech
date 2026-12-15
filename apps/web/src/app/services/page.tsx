import type { Metadata } from "next";
import { ContactCta } from "@/components/contact-cta";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { SectionHeading } from "@/components/section-heading";
import { ServiceCard } from "@/components/service-card";
import { TechnologyGroups } from "@/components/technology-groups";
import { developmentProcess } from "@/data/corporate-site";
import { cmsRobots, fallbackServices, getPublicPage, getPublicServices, publicPageCopy } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("services");
  return { title: page?.seo?.title ?? page?.title ?? "Services", description: page?.seo?.description ?? page?.description ?? "Explore Imperiial.tech services across web, mobile, SaaS, custom software, AI, cloud and product design.", alternates: { canonical: page?.seo?.canonicalUrl ?? "/services" }, robots: cmsRobots(page?.seo?.robots), openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined };
}

export default async function ServicesPage() {
  const [page, cmsServices] = await Promise.all([getPublicPage("services"), getPublicServices()]);
  const copy = publicPageCopy("services", page);
  const defaults = fallbackServices();
  const visibleServices = cmsServices.length ? cmsServices.map((service) => ({
    id: service.slug, cmsId: service.id, title: service.name, summary: service.summary, detail: service.detail,
    featuredMediaUrl: service.featuredMediaUrl, technologies: service.technologies,
    icon: defaults.find((candidate) => candidate.icon.name === service.icon)?.icon ?? defaults[0]!.icon,
  })) : defaults;

  return (
    <>
      <PageIntro eyebrow={copy.eyebrow} title={page?.title ?? copy.title} description={page?.description || copy.description} />
      <PageFeaturedImage src={page?.featuredImageUrl} alt={page?.title ?? copy.title} />
      <section className="section-block">
        <div className="container">
          <SectionHeading
            eyebrow="Capabilities"
            title={<>Explore the ways we can <span>work together.</span></>}
            description="These service areas are a starting point for a conversation. The right scope depends on the people, product and requirements involved."
          />
          <div className="service-detail-grid">
            {visibleServices.map((service) => <ServiceCard detailed key={service.id} service={service} />)}
          </div>
        </div>
      </section>
      <section className="section-block section-muted">
        <div className="container">
          <SectionHeading
            eyebrow="Technology approach"
            title={<>Tools should support <span>the product.</span></>}
            description={copy.approach}
          />
          <TechnologyGroups />
        </div>
      </section>
      <section className="section-block">
        <div className="container">
          <SectionHeading
            eyebrow="Development process"
            title={copy.processTitle}
            description={copy.processDescription}
          />
          <ol className="process-grid">
            {developmentProcess.map((step) => (
              <li className="process-step" key={step.number}>
                <span className="process-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <ContactCta eyebrow="Find the right starting point" title="Let’s scope the work together." />
    </>
  );
}
