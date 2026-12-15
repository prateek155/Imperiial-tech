import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Building2 } from "lucide-react";
import type { PublicStartup, StartupDistrict } from "@imperiial/types";

export function StartupCard({ startup, district, onFocus }: { startup: PublicStartup; district?: StartupDistrict | undefined; onFocus?: ((startup: PublicStartup) => void) | undefined }) {
  return (
    <article className="startup-card">
      <Link className="startup-card-main" href={`/startup/${startup.slug}`}>
        <span className="startup-card-logo">
          {startup.logoUrl
            ? <Image src={startup.logoUrl} alt={`${startup.name} logo`} width={52} height={52} unoptimized />
            : <Building2 aria-hidden="true" size={21} />}
        </span>
        <span className="startup-card-copy">
          <span className="startup-card-title-row">
            <strong>{startup.name}</strong>
            {startup.verified && <BadgeCheck aria-label="Verified startup" size={16} />}
          </span>
          <span className="startup-card-tagline">{startup.tagline}</span>
        </span>
        <ArrowUpRight aria-hidden="true" className="startup-card-arrow" size={18} />
      </Link>
      <div className="startup-card-meta">
        <span>{startup.industry}</span>
        <span>{district?.name ?? startup.districtSlug}</span>
        <span className={startup.verified ? "startup-status verified" : "startup-status"}>
          {startup.verified ? "Verified" : "Not verified"}
        </span>
      </div>
      {onFocus && <button className="startup-card-focus" onClick={() => onFocus(startup)} type="button">
        <Building2 aria-hidden="true" size={14} /> Focus in city
      </button>}
      {startup.websiteUrl && (
        <a className="startup-card-website" href={startup.websiteUrl} target="_blank" rel="noreferrer noopener">
          Visit website <ArrowUpRight aria-hidden="true" size={14} />
        </a>
      )}
    </article>
  );
}
