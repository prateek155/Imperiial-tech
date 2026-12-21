import type { Metadata } from "next";
import { ArrowUpRight, Mail } from "lucide-react";
import Image from "next/image";
import { ContactForm } from "@/components/contact-form";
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
    <section className="section-block contact-page-section">
      <div className="container contact-layout is-reversed">
        <div className="contact-form-panel">
          <div className="form-panel-heading">
            <h1>Send an inquiry</h1>
            <p>Fields marked with * are required. Phone number and service selection are optional.</p>
          </div>
          <ContactForm services={serviceOptions} />
        </div>

        <aside className="contact-sidebar is-hero-card">
          <span className="eyebrow">{copy.eyebrow || "Contact"}</span>
          <h2>{page?.title ?? copy.title}</h2>
          <p className="contact-sidebar-lead">{page?.description || copy.description}</p>
          {page?.featuredImageUrl ? (
            <div className="contact-side-thumb">
              <Image src={page.featuredImageUrl} alt={page.title ?? copy.title} fill sizes="(max-width: 960px) 100vw, 420px" unoptimized />
            </div>
          ) : null}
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
      </div>
    </section>
  );
}
