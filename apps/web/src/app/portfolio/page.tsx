import type { Metadata } from "next";
import { ContactCta } from "@/components/contact-cta";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { ProjectCard } from "@/components/project-card";
import { SectionHeading } from "@/components/section-heading";
import { portfolioProjects as fallbackPortfolio } from "@/data/corporate-site";
import { cmsRobots, getPublicPage, getPublicPortfolio, publicPageCopy } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("portfolio");
  return { title: page?.seo?.title ?? page?.title ?? "Portfolio", description: page?.seo?.description ?? page?.description ?? "A look at Imperiial.tech product and platform work, shared with clear context.", alternates: { canonical: page?.seo?.canonicalUrl ?? "/portfolio" }, robots: cmsRobots(page?.seo?.robots), openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined };
}

export default async function PortfolioPage() {
  const [page, cmsProjects] = await Promise.all([getPublicPage("portfolio"), getPublicPortfolio()]);
  const copy = publicPageCopy("portfolio", page);
  const portfolioProjects = cmsProjects.length ? cmsProjects.map((project) => ({ id: project.slug, cmsId: project.id, title: project.name, category: project.category, description: project.description, technologies: project.technologies, visualLabel: project.category, thumbnailUrl: project.thumbnailUrl, galleryUrls: project.galleryMediaUrls, externalUrl: project.externalUrl })) : fallbackPortfolio;

  return (
    <>
      <PageIntro eyebrow={copy.eyebrow} title={page?.title ?? copy.title} description={page?.description || copy.description} />
      <PageFeaturedImage src={page?.featuredImageUrl} alt={page?.title ?? copy.title} />
      <section className="section-block">
        <div className="container">
          <SectionHeading
            eyebrow="Selected work"
            title={<>Ideas in <span>progress.</span></>}
            description="Project cards are kept in structured content so approved case studies can be added as they become available."
          />
          <div className="portfolio-grid">
            {portfolioProjects.map((project) => <ProjectCard key={project.id} project={project} />)}
          </div>
          <p className="portfolio-note">{copy.note}</p>
        </div>
      </section>
      <ContactCta eyebrow="Your next project" title="Let’s build something worth sharing." />
    </>
  );
}
