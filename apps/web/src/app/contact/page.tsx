import type { Metadata } from "next";
import { ArrowUpRight, Mail } from "lucide-react";
import { ContactForm } from "@/components/contact-form";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { siteConfig } from "@/config/site";
import { cmsRobots, fallbackServices, getPublicPage, getPublicServices, publicPageCopy } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("contact");
  return { title: page?.seo?.title ?? page?.title ?? "Contact", description: page?.seo?.description ?? page?.description ?? "Contact Imperiial.tech to discuss a digital product, platform or technology project.", alternates: { canonical: page?.seo?.canonicalUrl ?? "/contact" }, robots: cmsRobots(page?.seo?.robots), openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined };
}

export default async function ContactPage() {
  const [page, cmsServices] = await Promise.all([getPublicPage("contact"), getPublicServices()]);
  const copy = publicPageCopy("contact", page);
  const serviceOptions = (cmsServices.length ? cmsServices : fallbackServices()).map((service) => ({
    id: service.id,
    name: "name" in service ? service.name : service.title,
  }));

  return (
    <>
      <PageIntro eyebrow={copy.eyebrow} title={page?.title ?? copy.title} description={page?.description || copy.description} />
      <PageFeaturedImage src={page?.featuredImageUrl} alt={page?.title ?? copy.title} />
      <section className="section-block contact-page-section">
        <div className="container contact-layout">
          <aside className="contact-sidebar">
            <p className="eyebrow">Let’s start with the details</p>
            <h2>{copy.sideTitle}</h2>
            <p>{copy.sideDescription}</p>
            <a className="contact-email-card" href={`mailto:${siteConfig.email}`}>
              <span className="contact-email-icon"><Mail aria-hidden="true" size={19} /></span>
              <span><small>Email</small><strong>{siteConfig.email}</strong></span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </a>
            <div className="contact-expectation">
              <span className="eyebrow">What helps</span>
              <p>A short description of the idea, who it is for and what you are hoping to work through.</p>
            </div>
          </aside>
          <div className="contact-form-panel">
            <div className="form-panel-heading">
              <h2>Send an inquiry</h2>
              <p>Fields marked with * are required. Phone number and service selection are optional.</p>
            </div>
            <ContactForm services={serviceOptions} />
          </div>
        </div>
      </section>
    </>
  );
}
