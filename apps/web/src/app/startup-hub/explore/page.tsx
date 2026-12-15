import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { StartupDirectoryBrowser } from "@/components/startup-directory-browser";
import { getPublicCitySnapshot, getPublicStartupDirectory } from "@/lib/public-startups";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Explore the Startup Hub city",
  description: "Explore the Startup Hub 3D city, district map and approved public startup profiles.",
  path: "/startup-hub/explore",
});

export default async function StartupExplorePage() {
  const [directory, city] = await Promise.all([getPublicStartupDirectory(), getPublicCitySnapshot()]);
  return (
    <div className="startup-hub-page startup-subpage">
      <section className="startup-subpage-hero"><div className="container"><p className="startup-eyebrow"><span /> CITY EXPLORER · INTERACTIVE 3D</p><h1>Explore the <span>city.</span></h1><p>Explore the districts in 3D, switch to the lightweight map, or browse public startup profiles. City building templates become company landmarks when a public building allocation is available.</p><div className="startup-concept-pill"><Compass aria-hidden="true" size={14} /> {city.districts.length} districts · interactive city scene</div></div></section>
      <section className="startup-explorer-section"><div className="container"><StartupDirectoryBrowser initialCity={city} initialData={directory} /></div></section>
    </div>
  );
}
