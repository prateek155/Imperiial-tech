import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Service } from "@/data/corporate-site";

type ServiceCardProps = {
  service: Service;
  detailed?: boolean;
};

export function ServiceCard({ service, detailed = false }: ServiceCardProps) {
  const Icon = service.icon;

  return (
    <article className={detailed ? "service-card service-card-detailed" : "service-card"} id={service.id}>
      {service.featuredMediaUrl && <div className="service-card-image"><Image src={service.featuredMediaUrl} alt="" fill sizes="(max-width: 720px) 100vw, 33vw" unoptimized /></div>}
      <div className="card-topline">
        <span className="icon-frame"><Icon aria-hidden="true" size={21} strokeWidth={1.7} /></span>
        <span className="card-index">{service.id.slice(0, 2).toUpperCase()}</span>
      </div>
      <h3>{service.title}</h3>
      <p>{detailed ? service.detail : service.summary}</p>
      {service.technologies && service.technologies.length > 0 && <ul className="tag-list service-card-tags">{service.technologies.slice(0, 5).map((technology) => <li key={technology}>{technology}</li>)}</ul>}
      {detailed ? (
        <Link className="card-link" href={service.cmsId ? `/services/${service.id}` : "/contact"}>
          {service.cmsId ? "Explore service" : "Discuss this service"} <ArrowUpRight aria-hidden="true" size={16} />
        </Link>
      ) : null}
    </article>
  );
}
