import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { siteConfig } from "@/config/site";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = {
  ...createPageMetadata({
    title: "Privacy Policy (Draft)",
    description: "Draft privacy notice covering accounts, startup profiles, uploaded media, and contact inquiries for Imperiial.tech.",
    path: "/privacy",
  }),
  robots: { index: false, follow: true },
};

const policySections = [
  {
    heading: "1. Information We Collect",
    body: "Depending on how you interact with Imperiial.tech and Imperiial Startup Hub, we process: (a) contact inquiry details (name, email, subject, message) submitted through our contact form; (b) founder/admin authentication identifiers (email address, display name, Firebase UID) when you sign in to an authorized portal; (c) startup application dossiers (company name, descriptions, founder/team notes, URLs, and city plot requests); and (d) operational telemetry such as hashed IP rate-limit counters to protect authentication and submission endpoints.",
  },
  {
    heading: "2. Uploaded Media & Brand Assets",
    body: "Images uploaded through the Startup Owner Portal (logos, covers, and building signage) and Admin Media Library (including 3D building GLB/GLTF models) are validated for MIME type, file signature, and size limits before storage in Cloudflare R2. Approved startup media appears publicly in Startup City only after administrator review and publication.",
  },
  {
    heading: "3. Session Cookies & Security",
    body: "Authenticated Admin Control Center and Startup Owner Portal sessions use HttpOnly, SameSite=Lax cookies backed by SHA-256 hashed opaque session tokens in PostgreSQL. Public website visitors are not issued tracking or advertising cookies.",
  },
  {
    heading: "4. Retention, Access & Data Deletion",
    body: `Approved public startup profiles and company media remain visible while published. To request export, correction, or deletion of your Startup Owner account, unpublished startup dossier, uploaded media assets, or contact inquiries, send a request from your registered email address to ${siteConfig.email}.`,
  },
];

export default function PrivacyPage() {
  return (
    <div className="section">
      <div className="container">
        <p className="legal-draft-banner" role="note">
          Draft policy — requires legal review before public indexing or production enforcement.
        </p>
        <PageIntro
          eyebrow="Legal & Privacy (Draft)"
          title="Privacy Policy"
          description="How Imperiial.tech handles account credentials, startup dossiers, uploaded media assets, and contact submissions across its corporate site and Startup Hub."
        />

        <div className="section-tight" style={{ display: "grid", gap: "1.25rem", maxWidth: "78ch" }}>
          {policySections.map((item) => (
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
