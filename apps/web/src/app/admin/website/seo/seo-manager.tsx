"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { asString, cmsRequest, type CmsRow } from "../cms-client";

type SeoSettings = { title: string; description: string; openGraphImageUrl?: string | null; sitemapEnabled: boolean };
type PageSeoDraft = { resourceType: "page" | "service" | "product" | "portfolio" | "blog"; resourceId: string; title: string; description: string; canonicalUrl: string; robots: string; openGraphMediaId: string };
const empty: SeoSettings = { title: "Imperiial.tech — Digital innovation", description: "Digital products, platforms and technology services from Imperiial.tech.", openGraphImageUrl: "", sitemapEnabled: true };
const emptyPageSeo: PageSeoDraft = { resourceType: "page", resourceId: "", title: "", description: "", canonicalUrl: "", robots: "index,follow", openGraphMediaId: "" };

export function SeoManager() {
  const [settings, setSettings] = useState<SeoSettings>(empty);
  const [metadata, setMetadata] = useState<CmsRow[]>([]);
  const [pageSeo, setPageSeo] = useState(emptyPageSeo);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await cmsRequest<{ draft: Partial<SeoSettings>; metadata: CmsRow[] }>("/seo");
      setSettings({ ...empty, ...response.draft }); setMetadata(response.metadata);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "SEO settings could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const response = await cmsRequest<{ draft: Partial<SeoSettings>; metadata: CmsRow[] }>("/seo");
        if (active) { setSettings({ ...empty, ...response.draft }); setMetadata(response.metadata); }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "SEO settings could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, []);

  async function save(publish: boolean) {
    const payload = { ...settings, openGraphImageUrl: settings.openGraphImageUrl?.trim() || null };
    setSaving(true); setError(""); setNotice("");
    try {
      await cmsRequest("/seo", { method: "PUT", body: JSON.stringify(payload) });
      if (publish) { await cmsRequest("/seo/publish", { method: "POST", body: "{}" }); setNotice("SEO settings published."); }
      else setNotice("SEO draft saved.");
      setSettings({ ...payload });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "SEO settings could not be saved."); }
    finally { setSaving(false); }
  }

  async function savePageSeo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const value = { ...pageSeo, title: pageSeo.title || null, description: pageSeo.description || null, canonicalUrl: pageSeo.canonicalUrl || null, openGraphMediaId: pageSeo.openGraphMediaId || null };
    try {
      await cmsRequest("/seo/page", { method: "PUT", body: JSON.stringify(value) });
      setNotice("Page metadata saved."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Page metadata could not be saved."); }
    finally { setSaving(false); }
  }

  return <AdminDashboard pageTitle="SEO Settings" requiredPermission="seo.manage"><div className="cms-content">
    <div className="admin-page-heading"><div><p className="admin-kicker">SEARCH VISIBILITY</p><h1>SEO Manager</h1><p>Set site defaults and review page-specific metadata. Unpublished content is excluded from public routes and the sitemap.</p></div></div>
    {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}{notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
    {loading ? <div className="cms-loading">Loading SEO settings…</div> : <>
      <form className="cms-panel cms-seo-form" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
        <div className="cms-panel-heading"><div><p className="admin-kicker">DEFAULT METADATA</p><h2>Website defaults</h2></div></div>
        <div className="cms-form-grid"><label className="cms-field"><span>Default title</span><input name="title" maxLength={180} required value={settings.title} onChange={(event) => setSettings({ ...settings, title: event.target.value })} /></label>
          <label className="cms-field"><span>Open Graph image URL</span><input name="openGraphImageUrl" type="url" value={settings.openGraphImageUrl ?? ""} onChange={(event) => setSettings({ ...settings, openGraphImageUrl: event.target.value })} /></label>
          <label className="cms-field is-wide"><span>Default description</span><textarea name="description" rows={3} maxLength={320} required value={settings.description} onChange={(event) => setSettings({ ...settings, description: event.target.value })} /></label>
          <label className="cms-toggle"><input name="sitemapEnabled" type="checkbox" checked={settings.sitemapEnabled} onChange={(event) => setSettings({ ...settings, sitemapEnabled: event.target.checked })} /><span>Include published CMS pages and posts in the sitemap</span></label>
        </div>
        <div className="cms-form-actions"><button className="admin-secondary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save SEO draft"}</button><button className="admin-primary-button" disabled={saving} onClick={() => void save(true)} type="button">Publish defaults</button></div>
      </form>
      <section className="cms-panel"><div className="cms-panel-heading"><div><p className="admin-kicker">PAGE METADATA</p><h2>{metadata.length} metadata records</h2><p>Metadata is applied to published pages and content detail routes.</p></div></div>
        {metadata.length ? <div className="cms-table-wrap"><table className="cms-table"><thead><tr><th>Type / record</th><th>Title</th><th>Canonical URL</th><th>Robots</th></tr></thead><tbody>{metadata.map((item) => <tr key={item.id}><td><strong>{asString(item.resourceType)}</strong><small className="cms-record-id" title={asString(item.resourceId)}>{asString(item.resourceId)}</small></td><td>{asString(item.title) || "Uses default"}</td><td>{asString(item.canonicalUrl) || "—"}</td><td>{asString(item.robots)}</td></tr>)}</tbody></table></div> : <div className="cms-empty"><strong>No page-specific SEO yet</strong><span>Page metadata will appear here when added to CMS content.</span></div>}
      </section>
      <section className="cms-panel"><div className="cms-panel-heading"><div><p className="admin-kicker">ADD OR UPDATE</p><h2>Page-specific metadata</h2><p>Copy a CMS record ID from its editor and set its SEO title, description, canonical URL and robots policy.</p></div></div>
        <form className="cms-form-grid" onSubmit={(event) => void savePageSeo(event)}>
          <label className="cms-field"><span>Content type</span><select value={pageSeo.resourceType} onChange={(event) => setPageSeo({ ...pageSeo, resourceType: event.target.value as PageSeoDraft["resourceType"] })}><option value="page">Page</option><option value="service">Service</option><option value="product">Product</option><option value="portfolio">Portfolio project</option><option value="blog">Blog post</option></select></label>
          <label className="cms-field"><span>Content record ID</span><input required value={pageSeo.resourceId} onChange={(event) => setPageSeo({ ...pageSeo, resourceId: event.target.value })} /></label>
          <label className="cms-field"><span>SEO title</span><input maxLength={180} value={pageSeo.title} onChange={(event) => setPageSeo({ ...pageSeo, title: event.target.value })} /></label>
          <label className="cms-field"><span>Canonical URL</span><input type="url" value={pageSeo.canonicalUrl} onChange={(event) => setPageSeo({ ...pageSeo, canonicalUrl: event.target.value })} /></label>
          <label className="cms-field is-wide"><span>Meta description</span><textarea rows={3} maxLength={320} value={pageSeo.description} onChange={(event) => setPageSeo({ ...pageSeo, description: event.target.value })} /></label>
          <label className="cms-field"><span>Robots</span><select value={pageSeo.robots} onChange={(event) => setPageSeo({ ...pageSeo, robots: event.target.value })}><option value="index,follow">index, follow</option><option value="noindex,follow">noindex, follow</option><option value="noindex,nofollow">noindex, nofollow</option></select></label>
          <label className="cms-field"><span>Open Graph media ID</span><input value={pageSeo.openGraphMediaId} onChange={(event) => setPageSeo({ ...pageSeo, openGraphMediaId: event.target.value })} /></label>
          <div className="cms-form-actions"><button className="admin-primary-button" disabled={saving} type="submit">Save page metadata</button></div>
        </form>
      </section>
    </>}
  </div></AdminDashboard>;
}
