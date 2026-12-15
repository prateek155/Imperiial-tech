import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { notFound } from "next/navigation";
import { ContactCta } from "@/components/contact-cta";
import { MarkdownContent } from "@/components/markdown-content";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { PageIntro } from "@/components/page-intro";
import { cmsRobots, getPublicPortfolioProject } from "@/lib/public-cms";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = await getPublicPortfolioProject(slug);
  if (!project) return { title: "Project not found", robots: { index: false, follow: false } };
  return {
    title: project.seo?.title ?? project.name,
    description: project.seo?.description ?? project.description,
    alternates: { canonical: project.seo?.canonicalUrl ?? `/portfolio/${project.slug}` },
    robots: cmsRobots(project.seo?.robots),
    openGraph: project.seo?.openGraphImageUrl ? { images: [project.seo.openGraphImageUrl] } : undefined,
  };
}

export default async function PortfolioDetailPage({ params }: Props) {
  const { slug } = await params;
  const project = await getPublicPortfolioProject(slug);
  if (!project) notFound();
  const galleryUrls = project.galleryMediaUrls ?? [];
  return <>
    <PageIntro eyebrow={project.category} title={project.name} description={project.description} />
    <PageFeaturedImage src={project.thumbnailUrl} alt={project.name} />
    <section className="section-block"><div className="container cms-detail-content">
      <div><p className="eyebrow">Project overview</p><MarkdownContent content={project.description} /></div>
      <aside><h2>Technologies</h2><ul className="tag-list">{project.technologies.map((technology) => <li key={technology}>{technology}</li>)}</ul>{project.externalUrl && <a className="text-link" href={project.externalUrl} target="_blank" rel="noreferrer">Visit project <ArrowUpRight size={16} /></a>}</aside>
    </div></section>
    {galleryUrls.length > 0 && <section className="section-block section-muted"><div className="container"><h2>Project gallery</h2><div className="cms-detail-gallery">{galleryUrls.map((url, index) => <Image key={`${url}-${index}`} src={url} alt={`${project.name} gallery image ${index + 1}`} width={680} height={420} loading="lazy" unoptimized />)}</div></div></section>}
    <ContactCta eyebrow="Your next project" title="Let’s build something worth sharing." />
  </>;
}
