import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Compass, Globe2, Layers3, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import { StartupCard } from "@/components/startup-card";
import { StartupCityMap } from "@/components/startup-city-map";
import { getPublicStartupDirectory } from "@/lib/public-startups";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Startup Hub — discover a city of new ideas",
  description: "Explore the Imperiial Startup Hub concept, its industry districts and approved public startup profiles.",
  path: "/startup-hub",
});

const benefits = [
  { icon: Globe2, title: "A place to be discovered", text: "A public profile can give each approved startup a clear place in the wider ecosystem." },
  { icon: Layers3, title: "Context by industry", text: "Districts organize discovery around the work a company does." },
  { icon: ShieldCheck, title: "Public information with care", text: "Only approved, published company details belong in the public directory." },
];

const steps = [
  { number: "01", title: "Explore districts", text: "Move between focused areas of the virtual business city." },
  { number: "02", title: "Find a company", text: "Search and filter public profiles by name, industry and district." },
  { number: "03", title: "Open a profile", text: "Learn from the company information it has chosen to publish." },
];

export default async function StartupHubPage() {
  const directory = await getPublicStartupDirectory({ pageSize: 3, sort: "latest" });

  return (
    <div className="startup-hub-page">
      <section className="startup-hero">
        <div className="startup-hero-grid" />
        <div className="container startup-hero-layout">
          <div className="startup-hero-copy">
            <p className="startup-eyebrow"><span /> IMPERIIAL.TECH · STARTUP HUB</p>
            <h1>A city for the <span>next wave</span> of business.</h1>
            <p className="startup-hero-description">A city-inspired way to discover startups, explore industries and find the ideas shaping what comes next.</p>
            <div className="startup-hero-actions">
              <Link className="startup-primary-button" href="/startup-hub/explore">Explore the city <ArrowRight aria-hidden="true" size={17} /></Link>
              <Link className="startup-secondary-button" href="/startup-hub/startups">Browse startups <ArrowUpRight aria-hidden="true" size={16} /></Link>
            </div>
            <p className="startup-release-note"><span /> Discovery preview is live · public startup profiles will appear as they are approved</p>
          </div>
          <div className="startup-hero-map-wrap"><StartupCityMap compact /><p className="startup-map-disclaimer">Illustrated concept map · no 3D city simulation is running</p></div>
        </div>
        <div aria-hidden="true" className="startup-hero-bottom-glow" />
      </section>

      <section className="startup-section startup-intro-section">
        <div className="container startup-intro-layout">
          <div><p className="startup-eyebrow"><span /> A DIFFERENT WAY TO DISCOVER</p><h2>More than a list.<br /><span>A connected landscape.</span></h2></div>
          <p className="startup-intro-copy">The Startup Hub brings an emerging business ecosystem into a city-inspired discovery interface. Browse by district, use focused search and open public company profiles from one place.</p>
        </div>
      </section>

      <section className="startup-section startup-district-section">
        <div className="container">
          <div className="startup-section-heading"><div><p className="startup-eyebrow"><span /> SIX INDUSTRY DISTRICTS</p><h2>Explore the districts.</h2></div><Link className="startup-text-link" href="/startup-hub/explore">Open city map <ArrowUpRight aria-hidden="true" size={15} /></Link></div>
          <div className="startup-district-grid">
            {directory.districts.map((district) => (
              <Link className={`startup-district-card accent-${district.accent}`} href={`/startup-hub/district/${district.slug}`} key={district.slug}>
                <span className="startup-district-symbol">{district.symbol}</span><span className="startup-district-content"><strong>{district.name}</strong><small>{district.description}</small></span><span className="startup-district-count">{district.startupCount} startups</span><ArrowUpRight aria-hidden="true" className="startup-district-arrow" size={17} />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="startup-section startup-featured-section">
        <div className="container">
          <div className="startup-section-heading"><div><p className="startup-eyebrow"><span /> PUBLIC PROFILES</p><h2>Featured startups.</h2></div><Link className="startup-text-link" href="/startup-hub/startups">View directory <ArrowUpRight aria-hidden="true" size={15} /></Link></div>
          {directory.items.length ? <div className="startup-card-grid">{directory.items.map((startup) => <StartupCard district={directory.districts.find((district) => district.slug === startup.districtSlug)} key={startup.id} startup={startup} />)}</div> : <div className="startup-featured-empty"><span><Sparkles aria-hidden="true" size={19} /></span><div><strong>Company profiles are coming into view.</strong><p>There are no approved public startup profiles yet. This directory contains no demo companies.</p></div><Link href="/startup-hub/startups">Open directory <ArrowRight aria-hidden="true" size={15} /></Link></div>}
        </div>
      </section>

      <section className="startup-section startup-how-section">
        <div className="container"><div className="startup-centered-heading"><p className="startup-eyebrow"><span /> HOW DISCOVERY WORKS</p><h2>From district to <span>company.</span></h2><p>One simple path to explore the ecosystem and reach the information companies publish.</p></div>
          <div className="startup-steps-grid">{steps.map((step) => <article className="startup-step-card" key={step.number}><span>{step.number}</span><Compass aria-hidden="true" size={18} /><h3>{step.title}</h3><p>{step.text}</p></article>)}</div>
        </div>
      </section>

      <section className="startup-section startup-benefits-section">
        <div className="container startup-benefits-layout"><div><p className="startup-eyebrow"><span /> BUILT FOR DISCOVERY</p><h2>A clearer way to<br /><span>show what you build.</span></h2><p className="startup-benefits-intro">The Hub is being shaped around useful context, thoughtful presentation and public information people can trust.</p><Link className="startup-text-link" href="/contact">Talk to Imperiial.tech <ArrowUpRight aria-hidden="true" size={15} /></Link></div><div className="startup-benefit-list">{benefits.map(({ icon: Icon, title, text }, index) => <article key={title}><span className="startup-benefit-icon"><Icon aria-hidden="true" size={18} /></span><span className="startup-benefit-copy"><small>0{index + 1}</small><strong>{title}</strong><p>{text}</p></span></article>)}</div></div>
      </section>

      <section className="startup-join-section"><div className="container startup-join-panel"><div className="startup-join-icon"><UsersRound aria-hidden="true" size={23} /></div><div><p className="startup-eyebrow"><span /> STARTUP OWNER PORTAL</p><h2>Apply to join Imperiial Startup City</h2><p>Register your company profile, request a district plot, and customize your virtual building once approved.</p></div><Link className="startup-primary-button" href="/startup-hub/portal">Open Owner Portal <ArrowRight aria-hidden="true" size={16} /></Link></div></section>
    </div>
  );
}
