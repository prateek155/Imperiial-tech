import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicCitySnapshot, getPublicStartupDirectory } from "@/lib/public-startups";
import { StartupDirectoryBrowser } from "@/components/startup-directory-browser";
import { createPageMetadata } from "@/lib/metadata";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const city = await getPublicCitySnapshot();
  const district = city.districts.find((entry) => entry.slug === slug);
  if (!district) {
    return {
      ...createPageMetadata({ title: "District not found", description: "This Startup Hub district does not exist.", path: "/startup-hub" }),
      robots: { index: false, follow: false },
    };
  }
  return createPageMetadata({
    title: district.name,
    description: district.description,
    path: `/startup-hub/district/${district.slug}`,
  });
}

export default async function StartupDistrictPage({ params }: Props) {
  const { slug } = await params;
  const [city, directory] = await Promise.all([
    getPublicCitySnapshot(),
    getPublicStartupDirectory({ district: slug }),
  ]);

  const district = city.districts.find((entry) => entry.slug === slug);
  if (!district) notFound();

  const districtPlots = city.plots.filter((plot) => plot.districtSlug === district.slug);
  const availablePlots = districtPlots.filter((plot) => plot.status === "AVAILABLE").length;

  return (
    <div className="startup-hub-page startup-subpage">
      <section className={`startup-district-hero accent-${district.accent}`}>
        <div className="container">
          <p className="startup-eyebrow"><span /> {district.industry.toUpperCase()} DISTRICT</p>
          <span className="startup-district-hero-symbol">{district.symbol}</span>
          <h1>{district.name}<span>.</span></h1>
          <p>{district.description}</p>
          <div className="startup-district-count-large">
            <strong>{district.startupCount}</strong>
            <span>approved public startups{districtPlots.length ? ` · ${availablePlots}/${districtPlots.length} plots available` : ""}</span>
          </div>
        </div>
      </section>
      <section className="startup-explorer-section">
        <div className="container">
          <StartupDirectoryBrowser initialCity={city} initialData={directory} initialDistrict={district.slug} initialView="map" />
          <div className="startup-back-explore">
            <Link href="/startup-hub/explore">← Back to the city map</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
