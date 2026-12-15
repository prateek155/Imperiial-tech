import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { PortfolioProject } from "@/data/corporate-site";

export function ProjectCard({ project }: { project: PortfolioProject }) {
  return (
    <article className="project-card">
      <div className="project-art" role="img" aria-label={`Abstract project preview for ${project.title}`}>
        {project.thumbnailUrl
          ? <Image src={project.thumbnailUrl} alt={project.title} fill sizes="(max-width: 720px) 100vw, 50vw" unoptimized />
          : <><div className="project-art-grid" /><div className="project-art-frame"><span>I.</span></div></>}
        <p>{project.visualLabel}</p>
        <span className="project-art-index">01 / 01</span>
      </div>
      <div className="project-card-copy">
        <div>
          <p className="eyebrow">{project.category}</p>
          <h3>{project.cmsId ? <Link href={`/portfolio/${project.id}`}>{project.title}</Link> : project.title}</h3>
        </div>
        {project.externalUrl ? <a className="project-card-arrow" href={project.externalUrl} target="_blank" rel="noreferrer" aria-label={`Open ${project.title}`}><ArrowUpRight aria-hidden="true" size={20} /></a> : project.cmsId ? <Link className="project-card-arrow" href={`/portfolio/${project.id}`} aria-label={`View ${project.title}`}><ArrowUpRight aria-hidden="true" size={20} /></Link> : <ArrowUpRight aria-hidden="true" className="project-card-arrow" size={20} />}
        <p className="project-description">{project.description}</p>
        <ul className="tag-list" aria-label="Technologies used">
          {project.technologies.map((technology) => <li key={technology}>{technology}</li>)}
        </ul>
      </div>
      {project.galleryUrls && project.galleryUrls.length > 0 && <div className="project-gallery" aria-label={`More images for ${project.title}`}>
        {project.galleryUrls.slice(0, 5).map((url, index) => <Image key={`${url}-${index}`} src={url} alt={`${project.title} image ${index + 2}`} width={260} height={150} loading="lazy" unoptimized />)}
      </div>}
    </article>
  );
}
