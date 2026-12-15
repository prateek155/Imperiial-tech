import type { Metadata } from "next";
import { ActionLink } from "@/components/action-link";
import { ContactCta } from "@/components/contact-cta";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { SectionHeading } from "@/components/section-heading";
import { aboutValues } from "@/data/page-copy";
import { cmsRobots, getPublicPage, publicPageCopy } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("about");
  return { title: page?.seo?.title ?? page?.title ?? "About", description: page?.seo?.description ?? page?.description ?? "Learn about Imperiial.tech’s mission, vision and approach to building digital products.", alternates: { canonical: page?.seo?.canonicalUrl ?? "/about" }, robots: cmsRobots(page?.seo?.robots), openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined };
}

export default async function AboutPage() {
  const page = await getPublicPage("about");
  const copy = publicPageCopy("about", page);

  return (
    <>
      <PageIntro eyebrow={copy.eyebrow} title={page?.title ?? copy.title} description={page?.description || copy.description} />
      <PageFeaturedImage src={page?.featuredImageUrl} alt={page?.title ?? copy.title} />
      <section className="section-block">
        <div className="container about-overview-grid">
          <div className="about-overview-copy">
            <p className="eyebrow">The company</p>
            <h2>{copy.overviewTitle}</h2>
            <p className="large-copy">{copy.overview}</p>
            <ActionLink href="/services" variant="text">See how we can help</ActionLink>
          </div>
          <div className="about-orbit-art" aria-hidden="true">
            <div className="about-orbit-ring ring-a" />
            <div className="about-orbit-ring ring-b" />
            <div className="about-orbit-core">I</div>
            <span>Ideas / Design / Systems</span>
          </div>
        </div>
      </section>
      <section className="section-block section-muted">
        <div className="container mission-vision-grid">
          <article className="mission-vision-card">
            <span className="strip-index">01 / PURPOSE</span>
            <h2>{copy.missionTitle}</h2>
            <p>{copy.mission}</p>
          </article>
          <article className="mission-vision-card">
            <span className="strip-index">02 / DIRECTION</span>
            <h2>{copy.visionTitle}</h2>
            <p>{copy.vision}</p>
          </article>
        </div>
      </section>
      <section className="section-block">
        <div className="container">
          <SectionHeading
            eyebrow="Core values"
            title={<>The principles behind <span>the product.</span></>}
            description="These values describe the way we want to approach the work and the choices that shape it."
          />
          <div className="values-grid">
            {aboutValues.map((value) => (
              <article className="value-card" key={value.number}>
                <span className="strip-index">{value.number}</span>
                <h3>{value.title}</h3>
                <p>{value.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="section-block section-muted">
        <div className="container philosophy-layout">
          <div>
            <p className="eyebrow">Development philosophy</p>
            <h2>{copy.philosophyTitle}</h2>
          </div>
          <p className="large-copy">{copy.philosophy}</p>
        </div>
      </section>
      <section className="section-block">
        <div className="container innovation-panel">
          <span className="innovation-mark" aria-hidden="true">02</span>
          <div>
            <p className="eyebrow">Innovation approach</p>
            <h2>{copy.innovationTitle}</h2>
            <p>{copy.innovation}</p>
          </div>
        </div>
      </section>
      <ContactCta eyebrow="Build with intention" title="Have an idea worth exploring?" />
    </>
  );
}
