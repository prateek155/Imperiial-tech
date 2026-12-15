import type { Metadata } from "next";
import { StartupDirectoryBrowser } from "@/components/startup-directory-browser";
import { getPublicStartupDirectory } from "@/lib/public-startups";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Startup directory",
  description: "Search and filter approved public startup profiles in the Imperiial Startup Hub.",
  path: "/startup-hub/startups",
});

export default async function StartupDirectoryPage() {
  const directory = await getPublicStartupDirectory();
  return (
    <div className="startup-hub-page startup-subpage">
      <section className="startup-subpage-hero"><div className="container"><p className="startup-eyebrow"><span /> APPROVED PUBLIC PROFILES</p><h1>Startup <span>directory.</span></h1><p>Search company names and industries, filter by district or verification status, and sort the public profiles.</p></div></section>
      <section className="startup-explorer-section"><div className="container"><StartupDirectoryBrowser heading={false} initialData={directory} initialView="list" /></div></section>
    </div>
  );
}
