import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = {
  ...createPageMetadata({
    title: "Terms of Use (Draft)",
    description: "Draft terms governing use of Imperiial.tech, Startup Owner Portal submissions, city plot requests, and media uploads.",
    path: "/terms",
  }),
  robots: { index: false, follow: true },
};

const termsSections = [
  {
    heading: "1. Scope of Service",
    body: "Imperiial.tech operates the corporate website, Admin Control Center, and the Imperiial Startup Hub virtual discovery city. Features and published startup listings may be updated, paused, or removed at any time.",
  },
  {
    heading: "2. Startup Owner Accounts & Verification",
    body: "Access to the Startup Owner Portal requires a verified email address via Firebase Authentication. Account holders are responsible for keeping credentials confidential and ensuring submitted company details and founder representations are accurate.",
  },
  {
    heading: "3. Plot Requests, Building Review & Publication",
    body: "Requesting an available plot inside Startup City holds the plot solely for administrator review and does not grant ownership, permanence, or guaranteed publication. Edits to an approved startup profile or 3D building appearance enter a review queue before becoming visible to the public.",
  },
  {
    heading: "4. Acceptable Uploads & Prohibited Conduct",
    body: "Uploaded brand assets must be raster images owned or licensed by your company and within published file-size and format restrictions. Attempting to bypass rate limits, upload executables or active scripts, claim another company's identity, or access unauthorized portal records is prohibited.",
  },
  {
    heading: "5. Inquiries & Account Support",
    body: `For questions regarding these draft terms, city allocations, or account suspension appeals, contact ${siteConfig.email}.`,
  },
];

export default function TermsPage() {
  return (
    <div className="section">
      <div className="container">
        <p className="legal-draft-banner" role="note">
          Draft terms — requires legal review before public indexing or production enforcement.
        </p>
        <PageIntro
          eyebrow="Terms of Use (Draft)"
          title="Terms & Guidelines"
          description="Draft operating terms for visitors, contact submitters, and companies onboarding into the Imperiial Startup Hub."
        />

        <div className="section-tight" style={{ display: "grid", gap: "1.25rem", maxWidth: "78ch" }}>
          {termsSections.map((item) => (
            <section key={item.heading} className="surface-card" style={{ padding: "1.35rem" }}>
              <h2 style={{ fontSize: "1.05rem", marginBottom: "0.55rem" }}>{item.heading}</h2>
              <p className="lead" style={{ margin: 0, fontSize: "0.92rem" }}>{item.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
