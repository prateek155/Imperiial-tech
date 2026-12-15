"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, RefreshCw, Send } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { cmsRequest } from "../cms-client";

type HomepageSection = {
  key: "hero" | "about" | "services" | "products" | "startupHub" | "contactCta";
  enabled: boolean;
  position: number;
  heading: string;
  description: string;
  imageUrl: string | null;
  primaryCtaText: string;
  primaryCtaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;
  selectedIds: string[];
};

const initialSections: HomepageSection[] = [
  { key: "hero", enabled: true, position: 0, heading: "Engineering ideas into powerful digital experiences.", description: "We build innovative digital products, intelligent platforms and scalable technology solutions that help businesses grow.", imageUrl: null, primaryCtaText: "Explore services", primaryCtaLink: "/services", secondaryCtaText: "Contact us", secondaryCtaLink: "/contact", selectedIds: [] },
  { key: "about", enabled: true, position: 1, heading: "Technology should make a meaningful idea possible.", description: "Imperiial.tech is building digital products and a virtual ecosystem that gives startups a place to be discovered.", imageUrl: null, primaryCtaText: "About Imperiial.tech", primaryCtaLink: "/about", secondaryCtaText: "", secondaryCtaLink: "", selectedIds: [] },
  { key: "services", enabled: true, position: 2, heading: "Services", description: "From early product definition through implementation, explore the kinds of technology work we are building around.", imageUrl: null, primaryCtaText: "View all services", primaryCtaLink: "/services", secondaryCtaText: "", secondaryCtaLink: "", selectedIds: [] },
  { key: "products", enabled: true, position: 3, heading: "Products and platforms", description: "Products and platforms from Imperiial.tech, presented with clear details as each overview is ready to share.", imageUrl: null, primaryCtaText: "Explore products", primaryCtaLink: "/products", secondaryCtaText: "", secondaryCtaLink: "", selectedIds: [] },
  { key: "startupHub", enabled: true, position: 5, heading: "A city-inspired place for startup discovery.", description: "Explore six industry districts, navigate the interactive 3D city, and open approved public startup profiles.", imageUrl: null, primaryCtaText: "Explore the Startup Hub", primaryCtaLink: "/startup-hub", secondaryCtaText: "", secondaryCtaLink: "", selectedIds: [] },
  { key: "contactCta", enabled: true, position: 7, heading: "Have an idea to explore?", description: "Tell us what you are thinking about.", imageUrl: null, primaryCtaText: "Start a conversation", primaryCtaLink: "/contact", secondaryCtaText: "", secondaryCtaLink: "", selectedIds: [] },
];

const labels: Record<HomepageSection["key"], string> = {
  hero: "Hero section", about: "About section", services: "Services section", products: "Products section", startupHub: "Startup Hub discovery", contactCta: "Contact CTA",
};

export function HomepageEditor() {
  const [sections, setSections] = useState(initialSections);
  const [published, setPublished] = useState<HomepageSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const result = await cmsRequest<{ sections?: HomepageSection[]; published?: { sections?: HomepageSection[] } }>("/homepage");
      if (result.sections?.length) setSections(result.sections);
      if (result.published?.sections) setPublished(result.published.sections);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Homepage settings could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const result = await cmsRequest<{ sections?: HomepageSection[]; published?: { sections?: HomepageSection[] } }>("/homepage");
        if (active) {
          if (result.sections?.length) setSections(result.sections);
          if (result.published?.sections) setPublished(result.published.sections);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Homepage settings could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, []);

  function update(index: number, changes: Partial<HomepageSection>) {
    setSections((current) => current.map((section, currentIndex) => currentIndex === index ? { ...section, ...changes } : section));
  }

  async function save(publish: boolean) {
    setSaving(true); setError(""); setNotice("");
    try {
      const normalized = sections.map((section) => ({ ...section, imageUrl: section.imageUrl?.trim() || null }));
      await cmsRequest("/homepage", { method: "PUT", body: JSON.stringify({ sections: normalized }) });
      if (publish) {
        await cmsRequest("/homepage/publish", { method: "POST", body: "{}" });
        setPublished(normalized);
        setNotice("Homepage changes are published. The public site refreshes within about a minute.");
      } else setNotice("Homepage draft saved. It is not public until published.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Homepage changes could not be saved."); }
    finally { setSaving(false); }
  }

  const ordered = [...sections].map((section, index) => ({ section, index })).sort((a, b) => a.section.position - b.section.position);

  return (
    <AdminDashboard pageTitle="Homepage" requiredPermission="website.update">
      <div className="cms-content">
        <div className="admin-page-heading"><div><p className="admin-kicker">WEBSITE CONTENT</p><h1>Homepage Manager</h1><p>Change sections independently, preview the draft, then publish it when it is ready.</p></div><div className="cms-toolbar"><button className="admin-secondary-button" onClick={() => setPreview((value) => !value)} type="button">{preview ? <EyeOff size={15} /> : <Eye size={15} />}{preview ? "Close preview" : "Preview draft"}</button><button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Reload</button></div></div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}{notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
        {loading ? <div className="cms-loading"><span className="admin-gate-spinner" />Loading homepage…</div> : <>
          {preview && <section className="cms-preview-banner"><p className="admin-kicker">DRAFT PREVIEW</p>{[...sections].filter((section) => section.enabled).sort((a, b) => a.position - b.position).map((section) => <article key={section.key}><small>{labels[section.key]}</small><h2>{section.heading || "Untitled section"}</h2><p>{section.description}</p>{section.primaryCtaText && <span className="cms-preview-cta">{section.primaryCtaText} → {section.primaryCtaLink}</span>}</article>)}</section>}
          <div className="cms-homepage-sections">{ordered.map(({ section, index }) => <section className="cms-panel cms-homepage-card" key={section.key}>
            <div className="cms-homepage-card-heading"><div><p className="admin-kicker">SECTION {String(section.position + 1).padStart(2, "0")}</p><h2>{labels[section.key]}</h2></div><label className="cms-toggle"><input type="checkbox" checked={section.enabled} onChange={(event) => update(index, { enabled: event.target.checked })} /><span>{section.enabled ? "Enabled" : "Disabled"}</span></label></div>
            <div className="cms-form-grid">
              <label className="cms-field"><span>Heading</span><input value={section.heading} onChange={(event) => update(index, { heading: event.target.value })} /></label>
              <label className="cms-field"><span>Section order</span><input type="number" min="0" max="100" value={section.position} onChange={(event) => update(index, { position: Number(event.target.value) })} /></label>
              <label className="cms-field is-wide"><span>Description</span><textarea rows={3} value={section.description} onChange={(event) => update(index, { description: event.target.value })} /></label>
              {(section.key === "hero" || section.key === "about" || section.key === "startupHub") && <label className="cms-field is-wide"><span>Image URL (optional)</span><input type="url" value={section.imageUrl ?? ""} onChange={(event) => update(index, { imageUrl: event.target.value || null })} placeholder="https://…" /></label>}
              <label className="cms-field"><span>Primary CTA text</span><input value={section.primaryCtaText} onChange={(event) => update(index, { primaryCtaText: event.target.value })} /></label>
              <label className="cms-field"><span>Primary CTA link</span><input value={section.primaryCtaLink} onChange={(event) => update(index, { primaryCtaLink: event.target.value })} /></label>
              {section.key === "hero" && <><label className="cms-field"><span>Secondary CTA text</span><input value={section.secondaryCtaText} onChange={(event) => update(index, { secondaryCtaText: event.target.value })} /></label><label className="cms-field"><span>Secondary CTA link</span><input value={section.secondaryCtaLink} onChange={(event) => update(index, { secondaryCtaLink: event.target.value })} /></label></>}
              {(section.key === "services" || section.key === "products") && <label className="cms-field is-wide"><span>Selected content IDs</span><textarea rows={2} value={section.selectedIds.join(", ")} onChange={(event) => update(index, { selectedIds: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} placeholder="Optional UUIDs separated by commas" /><small>Leave empty to show all published {section.key} in display order.</small></label>}
            </div>
          </section>)}</div>
          <div className="cms-sticky-actions"><span>Published homepage sections: {published.filter((section) => section.enabled).length || "Not published yet"}</span><div><button className="admin-secondary-button" disabled={saving} onClick={() => void save(false)} type="button">{saving ? "Saving…" : "Save draft"}</button><button className="admin-primary-button" disabled={saving} onClick={() => void save(true)} type="button"><Send size={15} />Publish changes</button></div></div>
        </>}
      </div>
    </AdminDashboard>
  );
}
