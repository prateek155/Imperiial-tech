import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, BadgeCheck, Building2, MapPin } from "lucide-react";
import { getPublicStartupProfile } from "@/lib/public-startups";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const startup = await getPublicStartupProfile(slug);
  return startup
    ? { title: `${startup.name} | Startup Hub`, description: startup.tagline }
    : { title: "Startup profile unavailable | Imperiial.tech" };
}

export default async function StartupProfilePage({ params }: Props) {
  const { slug } = await params;
  const startup = await getPublicStartupProfile(slug);
  if (!startup) notFound();

  return (
    <article className="startup-profile-page">
      <section className="startup-profile-hero">
        <div className="container">
          <p className="startup-eyebrow"><span /> PUBLIC STARTUP PROFILE</p>
          <div className="startup-profile-brand">
            <span>
              {startup.logoUrl
                ? <Image src={startup.logoUrl} alt={`${startup.name} logo`} width={58} height={58} unoptimized />
                : <Building2 aria-hidden="true" size={25} />}
            </span>
            <div>
              <p>
                {startup.industry} · {startup.districtName ?? `${startup.districtSlug} district`}
                {startup.foundedYear ? ` · Founded ${startup.foundedYear}` : ""}
              </p>
              <h1>
                {startup.name}
                {startup.verified && <BadgeCheck aria-label="Verified startup" size={23} />}
              </h1>
            </div>
          </div>
          <p className="startup-profile-tagline">{startup.tagline}</p>
          <div className="startup-profile-status">
            {startup.verified ? "Verified public profile" : "Public profile"}
            {startup.plotNumber ? ` · Plot ${startup.plotNumber}` : ""}
            {startup.roadName ? ` · ${startup.roadName}` : ""}
          </div>
          <div className="startup-hero-actions">
            {startup.websiteUrl && (
              <a className="startup-primary-button" href={startup.websiteUrl} target="_blank" rel="noreferrer noopener">
                Visit company website <ArrowUpRight aria-hidden="true" size={16} />
              </a>
            )}
            <Link className="startup-secondary-button" href="/startup-hub/explore">
              <MapPin aria-hidden="true" size={15} /> View in 3D city
            </Link>
          </div>
        </div>
      </section>
      <section className="startup-profile-content">
        <div className="container cms-detail-content">
          <div>
            <p className="eyebrow">About the company</p>
            <p>{startup.description || startup.tagline}</p>
            {startup.founderInfo && (
              <>
                <h2>Founders</h2>
                <p>{startup.founderInfo}</p>
              </>
            )}
            {startup.teamInfo && (
              <>
                <h2>Team</h2>
                <p>{startup.teamInfo}</p>
              </>
            )}
          </div>
          <aside>
            <h2>Products &amp; Services</h2>
            {startup.productsServices?.length ? (
              <ul className="tag-list">
                {startup.productsServices.map((item) => <li key={item}>{item}</li>)}
              </ul>
            ) : (
              <p className="cms-help-note">Listed company offerings appear here.</p>
            )}
            {startup.socialLinks && startup.socialLinks.length > 0 && (
              <>
                <h2>Links</h2>
                <ul>
                  {startup.socialLinks.map((link) => (
                    <li key={link.href}>
                      <a href={link.href} target="_blank" rel="noreferrer noopener">{link.label} ↗</a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        </div>
      </section>
    </article>
  );
}
