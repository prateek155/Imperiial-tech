import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import Link from "next/link";
import { ActionLink } from "@/components/action-link";
import { ContactCta } from "@/components/contact-cta";
import { HeroArtwork } from "@/components/hero-artwork";
import { ProductCard } from "@/components/product-card";
import { SectionHeading } from "@/components/section-heading";
import { ServiceCard } from "@/components/service-card";
import { StartupCityPreview } from "@/components/startup-city-preview";
import { TechnologyGroups } from "@/components/technology-groups";
import { pageCopy } from "@/data/page-copy";
import { principles } from "@/data/corporate-site";
import { cmsRobots, fallbackProducts, fallbackServices, getPublicPage, getPublicProducts, getPublicServices, getPublicSiteBundle, publicPageCopy } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const [page, bundle] = await Promise.all([getPublicPage("home"), getPublicSiteBundle()]);
  return {
    title: page?.seo?.title ?? page?.title ?? "Digital products and technology",
    description: page?.seo?.description ?? page?.description ?? (typeof bundle.seo.description === "string" ? bundle.seo.description : "Imperiial.tech builds digital products, platforms and technology solutions for businesses and startups."),
    alternates: { canonical: page?.seo?.canonicalUrl ?? "/" },
    robots: cmsRobots(page?.seo?.robots),
    openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined,
  };
}

export default async function HomePage() {
  const [page, bundle, cmsServices, cmsProducts] = await Promise.all([
    getPublicPage("home"), getPublicSiteBundle(), getPublicServices(), getPublicProducts(),
  ]);
  const copy = publicPageCopy("home", page);
  const sections = bundle.homepage.sections ?? [];
  const section = (key: string) => sections.find((item) => item.key === key && item.enabled);
  const isSectionEnabled = (key: string) => sections.length === 0 || Boolean(section(key));
  const hero = section("hero");
  const about = section("about");
  const servicesSection = section("services");
  const productsSection = section("products");
  const startup = section("startupHub");
  const contactCta = section("contactCta");
  const defaults = fallbackServices();
  const allServices = cmsServices.length ? cmsServices.map((service) => ({
    id: service.slug, cmsId: service.id, title: service.name, summary: service.summary, detail: service.detail,
    featuredMediaUrl: service.featuredMediaUrl, technologies: service.technologies,
    icon: defaults.find((candidate) => candidate.icon.name === service.icon)?.icon ?? defaults[0]!.icon,
  })) : defaults;
  const allProducts = cmsProducts.length ? cmsProducts.map((product) => ({ id: product.slug, cmsId: product.id, name: product.name, category: product.category, summary: product.summary, detail: product.detail, coverUrl: product.coverUrl, logoUrl: product.logoUrl, websiteUrl: product.websiteUrl, ctaText: product.ctaText, features: product.features, technologies: product.technologies })) : fallbackProducts();
  const displayedServices = servicesSection?.selectedIds.length ? servicesSection.selectedIds.map((id) => allServices.find((item) => item.cmsId === id || item.id === id)).filter((item): item is (typeof allServices)[number] => Boolean(item)) : allServices;
  const displayedProducts = productsSection?.selectedIds.length ? productsSection.selectedIds.map((id) => allProducts.find((item) => item.cmsId === id || item.id === id)).filter((item): item is (typeof allProducts)[number] => Boolean(item)) : allProducts;
  const heroHeading = hero?.heading || `${copy.heroTitle} ${copy.heroAccent}`;

  return (
    <>
      <div className="home-managed-sections">
      {isSectionEnabled("hero") && <>
      <section className="home-hero" style={{ order: hero?.position ?? 0 }}>
        <div className="container hero-layout">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-mark" />{copy.heroEyebrow}</p>
            <h1>{heroHeading}</h1>
            <p className="hero-description">{hero?.description || copy.heroDescription}</p>
          <div className="hero-actions">
              <ActionLink href={hero?.primaryCtaLink || "/services"}>{hero?.primaryCtaText || "Explore our work"}</ActionLink>
              <Link className="text-link" href={hero?.secondaryCtaLink || "/contact"}>{hero?.secondaryCtaText || "Get in touch"} <ArrowRight aria-hidden="true" size={17} /></Link>
            </div>
            <div className="hero-note"><span className="hero-note-rule" />Thoughtful technology, built with intent</div>
          </div>
          <HeroArtwork imageUrl={hero?.imageUrl} />
          <a className="scroll-cue" href="#company-intro"><span />Scroll to explore</a>
        </div>
      </section>
      </>}

      {isSectionEnabled("about") && <>
      <section className="intro-section section-block" id="company-intro" style={{ order: about?.position ?? 1 }}>
        <div className="container intro-grid">
          <div className="intro-marker"><span>01</span><span>About Imperiial.tech</span></div>
          <div className="intro-copy">
            <p className="eyebrow">{copy.aboutEyebrow}</p>
            <h2>{about?.heading || copy.aboutTitle}</h2>
            <p className="large-copy">{about?.description || copy.aboutBody}</p>
            <ActionLink href={about?.primaryCtaLink || "/about"} variant="text">{about?.primaryCtaText || "Get to know us"}</ActionLink>
          </div>
          <div className={`intro-aside ${about?.imageUrl ? "has-cms-image" : ""}`}>
            {about?.imageUrl && <Image src={about.imageUrl} alt="" width={320} height={220} className="intro-cms-image" loading="lazy" unoptimized />}
            <div className="intro-aside-line" />
            <p>{about?.description || copy.aboutDescription}</p>
            <span>Ideas / Design / Systems</span>
          </div>
        </div>
        <div className="container home-purpose-grid">
          <article className="home-purpose-card">
            <span className="strip-index">01 / PURPOSE</span>
            <h3>{pageCopy.about.missionTitle}</h3>
            <p>{pageCopy.about.mission}</p>
          </article>
          <article className="home-purpose-card">
            <span className="strip-index">02 / DIRECTION</span>
            <h3>{pageCopy.about.visionTitle}</h3>
            <p>{pageCopy.about.vision}</p>
          </article>
        </div>
      </section>
      </>}

      {isSectionEnabled("services") && <>
      <section className="section-block section-muted" style={{ order: servicesSection?.position ?? 2 }}>
        <div className="container">
          <SectionHeading
            eyebrow="What we do"
            title={servicesSection?.heading || <>Digital work, from <span>idea to implementation.</span></>}
            description={servicesSection?.description || copy.servicesDescription}
          />
          <div className="service-grid">
            {displayedServices.slice(0, 6).map((service) => <ServiceCard key={service.id} service={service} />)}
          </div>
          <div className="section-end-link"><Link className="text-link" href={servicesSection?.primaryCtaLink || "/services"}>{servicesSection?.primaryCtaText || "View all services"} <ArrowRight aria-hidden="true" size={17} /></Link></div>
        </div>
      </section>
      </>}

      {isSectionEnabled("products") && <>
      <section className="section-block product-teaser-section" style={{ order: productsSection?.position ?? 3 }}>
        <div className="container">
          <div className="split-heading">
            <SectionHeading
              eyebrow="Our products"
              title={productsSection?.heading || <>Ideas shaped into <span>digital products.</span></>}
              description={productsSection?.description || copy.productsDescription}
            />
            <Link className="text-link" href={productsSection?.primaryCtaLink || "/products"}>{productsSection?.primaryCtaText || "Explore products"} <ArrowRight aria-hidden="true" size={17} /></Link>
          </div>
          <div className="product-list home-product-list">
            {displayedProducts.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </div>
      </section>
      </>}

      <section className="section-block section-muted" style={{ order: 4 }}>
        <div className="container">
          <SectionHeading eyebrow="How we think" title={<>Good work grows from <span>good decisions.</span></>} description={copy.principlesDescription} align="center" />
          <div className="principles-grid">{principles.map(({ title, description, icon: Icon }, index) => <article className="principle-card" key={title}><div className="principle-topline"><Icon aria-hidden="true" size={20} strokeWidth={1.7} /><span>0{index + 1}</span></div><h3>{title}</h3><p>{description}</p></article>)}</div>
        </div>
      </section>

      {isSectionEnabled("startupHub") && <section className="hub-teaser-section section-block" style={{ order: startup?.position ?? 5 }}>
        <div className="container hub-teaser-grid">
          <div className="hub-teaser-copy">
            <p className="eyebrow"><span className="eyebrow-mark" />{copy.hubEyebrow}</p>
            <h2>{startup?.heading || copy.hubTitle}</h2>
            <p className="large-copy">{startup?.description || copy.hubDescription}</p>
            <ul className="check-list">
              <li><Check aria-hidden="true" size={16} />Six industry districts to explore</li>
              <li><Check aria-hidden="true" size={16} />Search and filters for public profiles</li>
              <li><Check aria-hidden="true" size={16} />Startup listings appear after approval</li>
            </ul>
            <ActionLink href={startup?.primaryCtaLink || "/startup-hub"} variant="secondary">{startup?.primaryCtaText || "Explore the Startup Hub"}</ActionLink>
          </div>
          <StartupCityPreview imageUrl={startup?.imageUrl} />
        </div>
      </section>
      }

      <section className="section-block section-muted" style={{ order: 6 }}>
        <div className="container">
          <SectionHeading eyebrow="Technology foundation" title={<>A stack designed for <span>useful products.</span></>} description={copy.technologyDescription} />
          <TechnologyGroups />
          <p className="technology-note"><span className="note-dot" />The technologies shown reflect the current Imperiial.tech platform foundation.</p>
        </div>
      </section>

      {isSectionEnabled("contactCta") && <div style={{ order: contactCta?.position ?? 7 }}><ContactCta
        eyebrow="Have a project in mind?"
        title={contactCta?.heading || "Let’s talk about what you want to build."}
        description={contactCta?.description || "Start with the idea, the people it serves and the challenge you want to work through."}
        buttonText={contactCta?.primaryCtaText || "Start a conversation"}
        buttonHref={contactCta?.primaryCtaLink || "/contact"}
      /></div>}
      </div>

      <div className="home-bottom-note"><div className="container"><span>IMPERIIAL.TECH</span><span>Build with intention <ArrowUpRight aria-hidden="true" size={14} /></span></div></div>
    </>
  );
}
