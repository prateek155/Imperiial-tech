"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, Check, Copy, Eye, FilePlus2, Pencil, RefreshCw, Send, Trash2, X } from "lucide-react";
import type { AdminPermissionKey } from "@imperiial/types";
import { AdminDashboard } from "../dashboard/admin-dashboard";
import { asList, asString, cmsRequest, type CmsRow } from "./cms-client";
import { MarkdownEditor } from "./markdown-editor";
import { BlogTaxonomyManager } from "./blog/blog-taxonomy";

type Field = { key: string; label: string; kind?: "textarea" | "list" | "json" | "url" | "number" | "checkbox"; required?: boolean; help?: string };
type ResourceConfig = { title: string; intro: string; resource: string; permission: AdminPermissionKey; fields: Field[]; nameKey: string; descKey: string };
type ContentModule = "pages" | "services" | "products" | "portfolio" | "blog";

const configurations: Record<ContentModule, ResourceConfig> = {
  pages: {
    title: "Pages", intro: "Manage the public pages and their reusable content sections.", resource: "pages", permission: "pages.read", nameKey: "title", descKey: "description",
    fields: [
      { key: "title", label: "Page title", required: true }, { key: "slug", label: "Slug", required: true, help: "Lowercase words separated by hyphens." },
      { key: "description", label: "Description", kind: "textarea" },
      { key: "featuredMediaId", label: "Featured media ID", help: "Choose an image in Media Library and paste its ID." },
      { key: "sections", label: "Content sections (JSON)", kind: "json", help: "Use sections with key, type, position, enabled and content. Section types: hero, rich_text, image, cta, service_grid, product_grid, custom." },
    ],
  },
  services: {
    title: "Services", intro: "Manage service names, features, featured status and display order.", resource: "services", permission: "services.read", nameKey: "name", descKey: "summary",
    fields: [
      { key: "name", label: "Service name", required: true }, { key: "slug", label: "Slug", required: true }, { key: "summary", label: "Short description", kind: "textarea", required: true },
      { key: "detail", label: "Detailed content", kind: "textarea" }, { key: "icon", label: "Icon key", help: "Lucide icon name, for example Code2 or Layers." },
      { key: "featuredMediaId", label: "Featured media ID" }, { key: "features", label: "Features & benefits", kind: "list", help: "One item per line." },
      { key: "technologies", label: "Technology tags", kind: "list", help: "One item per line." },
      { key: "featured", label: "Feature this service", kind: "checkbox" }, { key: "position", label: "Display order", kind: "number" },
    ],
  },
  products: {
    title: "Products", intro: "Manage product overviews, taglines, media and features. MIGME remains editable here.", resource: "products", permission: "products.read", nameKey: "name", descKey: "summary",
    fields: [
      { key: "name", label: "Product name", required: true }, { key: "slug", label: "Slug", required: true },
      { key: "tagline", label: "Tagline" }, { key: "category", label: "Category" },
      { key: "summary", label: "Short description", kind: "textarea", required: true }, { key: "detail", label: "Detailed description", kind: "textarea" },
      { key: "logoMediaId", label: "Logo media ID" }, { key: "coverMediaId", label: "Cover image media ID" },
      { key: "galleryMediaIds", label: "Gallery screenshot IDs", kind: "list" },
      { key: "features", label: "Features", kind: "list" }, { key: "technologies", label: "Technologies", kind: "list" },
      { key: "websiteUrl", label: "Product website URL", kind: "url" }, { key: "ctaText", label: "CTA text" },
      { key: "featured", label: "Feature this product", kind: "checkbox" }, { key: "position", label: "Display order", kind: "number" },
    ],
  },
  portfolio: {
    title: "Portfolio", intro: "Share approved project details without unsupported claims.", resource: "portfolio", permission: "portfolio.read", nameKey: "name", descKey: "description",
    fields: [
      { key: "name", label: "Project name", required: true }, { key: "slug", label: "Slug", required: true }, { key: "description", label: "Description", kind: "textarea", required: true },
      { key: "category", label: "Category" }, { key: "technologies", label: "Technologies", kind: "list" }, { key: "thumbnailMediaId", label: "Thumbnail media ID" },
      { key: "galleryMediaIds", label: "Gallery media IDs", kind: "list" }, { key: "externalUrl", label: "Project link", kind: "url" },
      { key: "featured", label: "Feature this project", kind: "checkbox" }, { key: "position", label: "Display order", kind: "number" },
    ],
  },
  blog: {
    title: "Blog", intro: "Write, review and publish articles using the safe Markdown editor. HTML is treated as plain text.", resource: "blog", permission: "blog.read", nameKey: "title", descKey: "excerpt",
    fields: [
      { key: "title", label: "Article title", required: true }, { key: "slug", label: "Slug", required: true }, { key: "excerpt", label: "Excerpt", kind: "textarea" },
      { key: "content", label: "Article content", kind: "textarea", required: true }, { key: "featuredMediaId", label: "Featured media ID" },
      { key: "categoryId", label: "Category ID" }, { key: "tagIds", label: "Tag IDs", kind: "list", help: "Use comma separated tag IDs." },
    ],
  },
};

type TaxonomyItem = { id: string; name: string; slug: string };

function fieldValue(value: unknown, kind: Field["kind"]): string | boolean {
  if (kind === "checkbox") return Boolean(value);
  if (kind === "list") return asList(value).join("\n");
  if (kind === "json") return JSON.stringify(value ?? [], null, 2);
  if (typeof value === "number") return String(value);
  return asString(value);
}

function payloadValue(value: FormDataEntryValue | null, kind: Field["kind"], key: string, form: FormData) {
  const text = typeof value === "string" ? value.trim() : "";
  if (kind === "checkbox") return value === "on";
  if (key === "tagIds") return form.getAll(key).filter((item): item is string => typeof item === "string");
  if (kind === "number") return text ? Number(text) : 0;
  if (kind === "json") {
    if (!text) return [];
    try { return JSON.parse(text) as unknown; }
    catch { throw new Error("Content sections must contain valid JSON."); }
  }
  if (kind === "list") return text ? text.split(/[\n,]/).map((item) => item.trim()).filter(Boolean) : [];
  if (kind === "url" || ["featuredMediaId", "logoMediaId", "coverMediaId", "thumbnailMediaId", "externalUrl", "websiteUrl", "categoryId"].includes(key)) return text || null;
  return text;
}

export function ContentManager({ module }: { module: ContentModule }) {
  const config = configurations[module];
  const [rows, setRows] = useState<CmsRow[]>([]);
  const [taxonomy, setTaxonomy] = useState<{ categories: TaxonomyItem[]; tags: TaxonomyItem[] }>({ categories: [], tags: [] });
  const [selected, setSelected] = useState<CmsRow | null>(null);
  const [blogContent, setBlogContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<CmsRow | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try { setRows(await cmsRequest<CmsRow[]>(`/content/${config.resource}`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Content could not be loaded."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const data = await cmsRequest<CmsRow[]>(`/content/${config.resource}`);
        if (active) setRows(data);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Content could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [config.resource]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {};
    try {
      for (const field of config.fields) body[field.key] = payloadValue(form.get(field.key), field.kind, field.key, form);
      setSaving(true); setError(""); setNotice("");
      const result = await cmsRequest<CmsRow>(selected ? `/content/${config.resource}/${selected.id}` : `/content/${config.resource}`, {
        method: selected ? "PATCH" : "POST", body: JSON.stringify(body),
      });
      setNotice(selected ? "Changes saved as a draft." : "Draft created.");
      setSelected(null);
      setRows((current) => selected ? current.map((row) => row.id === result.id ? result : row) : [result, ...current]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The content could not be saved."); }
    finally { setSaving(false); }
  }

  async function setPublished(row: CmsRow, publish: boolean) {
    try {
      await cmsRequest(`/content/${config.resource}/${row.id}/${publish ? "publish" : "unpublish"}`, { method: "POST", body: "{}" });
      setNotice(publish ? "Content published." : "Content moved back to draft.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The publishing action failed."); }
  }

  async function archiveRow(row: CmsRow) {
    if (!window.confirm(`Archive “${asString(row[config.nameKey])}”? It will be removed from public views.`)) return;
    try {
      await cmsRequest(`/content/${config.resource}/${row.id}/archive`, { method: "POST", body: "{}" });
      setNotice("Content archived.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The archive action failed."); }
  }

  async function remove(row: CmsRow) {
    if (!window.confirm(`Delete “${asString(row[config.nameKey])}”? This removes it from the public website.`)) return;
    try {
      await cmsRequest(`/content/${config.resource}/${row.id}`, { method: "DELETE" });
      setRows((current) => current.filter((entry) => entry.id !== row.id));
      setNotice("Content deleted.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The content could not be deleted."); }
  }

  async function copyId(id: string) {
    try { await navigator.clipboard.writeText(id); setNotice("Content ID copied."); }
    catch { setError("The browser could not copy this content ID."); }
  }

  const sortedRows = useMemo(() => [...rows].sort((left, right) => Number(left.position ?? 0) - Number(right.position ?? 0)), [rows]);

  return (
    <AdminDashboard pageTitle={config.title} requiredPermission={config.permission}>
      <div className="cms-content">
        <div className="admin-page-heading"><div><p className="admin-kicker">WEBSITE CONTENT</p><h1>{config.title}</h1><p>{config.intro}</p></div><button className="admin-primary-button" onClick={() => { setSelected({ id: "" }); setBlogContent(""); setError(""); }} type="button"><FilePlus2 size={16} /> New {module === "blog" ? "article" : module === "pages" ? "page" : config.title.toLowerCase().replace(/s$/, "")}</button></div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}{notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
        {module === "blog" && <BlogTaxonomyManager onChange={setTaxonomy} />}
        {selected !== null && <div className="cms-editor-overlay" role="presentation"><section className="cms-editor" role="dialog" aria-modal="true" aria-labelledby="cms-editor-title">
          <div className="cms-editor-heading"><div><p className="admin-kicker">{selected.id ? "EDIT DRAFT" : "NEW DRAFT"}</p><h2 id="cms-editor-title">{selected.id ? "Edit content" : `Create ${config.title.toLowerCase().replace(/s$/, "")}`}</h2></div><button className="admin-icon-button" aria-label="Close editor" onClick={() => { setSelected(null); setBlogContent(""); }} type="button"><X size={18} /></button></div>
          <form key={`${module}-${selected.id || "new"}`} className="cms-form-grid" onSubmit={(event) => void save(event)}>
            {config.fields.map((field) => <label className={`cms-field ${field.kind === "textarea" || field.kind === "json" || field.kind === "list" ? "is-wide" : ""}`} key={field.key}>
              <span>{field.label}{field.required ? " *" : ""}</span>
              {module === "blog" && field.key === "categoryId"
                ? <select name={field.key} defaultValue={asString(selected.categoryId)}><option value="">No category</option>{taxonomy.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                : module === "blog" && field.key === "tagIds"
                  ? <select name={field.key} multiple defaultValue={asList(selected.tagIds)} aria-label="Article tags">{taxonomy.tags.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                  : module === "blog" && field.key === "content"
                ? <MarkdownEditor name={field.key} value={blogContent} onChange={setBlogContent} />
                : field.kind === "textarea" || field.kind === "json" || field.kind === "list"
                ? <textarea required={field.required} name={field.key} rows={field.kind === "json" ? 9 : field.key === "content" ? 14 : 4} defaultValue={fieldValue(selected[field.key], field.kind) as string} />
                : field.kind === "checkbox"
                  ? <input type="checkbox" name={field.key} defaultChecked={Boolean(selected[field.key])} />
                  : <input required={field.required} name={field.key} type={field.kind === "number" ? "number" : field.kind === "url" ? "url" : "text"} defaultValue={fieldValue(selected[field.key], field.kind) as string} />}
              {field.help && <small>{field.help}</small>}
            </label>)}
            <div className="cms-form-actions"><button className="admin-secondary-button" onClick={() => { setSelected(null); setBlogContent(""); }} type="button">Cancel</button><button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save draft"}</button></div>
          </form>
        </section></div>}

        {preview && <div className="cms-editor-overlay" role="presentation"><section className="cms-editor cms-preview" role="dialog" aria-modal="true" aria-labelledby="cms-preview-title">
          <div className="cms-editor-heading"><div><p className="admin-kicker">CONTENT PREVIEW</p><h2 id="cms-preview-title">{asString(preview[config.nameKey])}</h2></div><button className="admin-icon-button" aria-label="Close preview" onClick={() => setPreview(null)} type="button"><X size={18} /></button></div>
          <p className="cms-preview-slug">/{asString(preview.slug)}</p><p>{asString(preview[config.descKey])}</p>
          {config.resource === "pages" && Array.isArray(preview.sections) && preview.sections.map((section, index) => <pre className="cms-preview-section" key={index}>{JSON.stringify(section, null, 2)}</pre>)}
          {config.resource === "blog" && <div className="cms-preview-copy">{asString(preview.content).split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>}
          {config.resource !== "pages" && config.resource !== "blog" && <p className="cms-preview-meta">Status: {asString(preview.status) || "DRAFT"}</p>}
        </section></div>}

        <section className="cms-panel cms-list-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">CONTENT LIBRARY</p><h2>{rows.length} {rows.length === 1 ? "item" : "items"}</h2></div><button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button></div>
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" />Loading content…</div> : sortedRows.length ? <div className="cms-table-wrap"><table className="cms-table"><thead><tr><th>Content</th><th>Status</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{sortedRows.map((row) => <tr key={row.id}>
            <td><strong>{asString(row[config.nameKey]) || "Untitled"}</strong><small>/{asString(row.slug)}</small><small className="cms-record-id" title={row.id}>{row.id}</small>{config.resource === "pages" && row.isSystem === true && <small className="cms-system-label">Essential system route · deletion locked</small>}</td>
            <td><span className={`cms-status-pill ${row.status === "PUBLISHED" ? "is-published" : "is-draft"}`}>{asString(row.status) || "DRAFT"}</span></td>
            <td>{row.updatedAt ? new Date(row.updatedAt).toLocaleDateString() : "—"}</td>
            <td><div className="cms-row-actions"><button className="admin-icon-button" aria-label={`Copy ID for ${asString(row[config.nameKey])}`} onClick={() => void copyId(row.id)} type="button"><Copy size={15} /></button><button className="admin-icon-button" aria-label={`Preview ${asString(row[config.nameKey])}`} onClick={() => setPreview(row)} type="button"><Eye size={15} /></button><button className="admin-icon-button" aria-label={`Edit ${asString(row[config.nameKey])}`} onClick={() => { setSelected(row); setBlogContent(asString(row.content)); }} type="button"><Pencil size={15} /></button>{row.status === "PUBLISHED" ? <button className="admin-icon-button" aria-label={`Unpublish ${asString(row[config.nameKey])}`} onClick={() => void setPublished(row, false)} type="button"><X size={15} /></button> : <button className="admin-icon-button" aria-label={`Publish ${asString(row[config.nameKey])}`} onClick={() => void setPublished(row, true)} type="button"><Send size={15} /></button>}{row.isSystem !== true && row.status !== "ARCHIVED" && <button className="admin-icon-button" aria-label={`Archive ${asString(row[config.nameKey])}`} onClick={() => void archiveRow(row)} type="button"><Archive size={15} /></button>}{row.isSystem !== true && <button className="admin-icon-button is-danger" aria-label={`Delete ${asString(row[config.nameKey])}`} onClick={() => void remove(row)} type="button"><Trash2 size={15} /></button>}</div></td>
          </tr>)}</tbody></table></div> : <div className="cms-empty"><Check size={20} /><strong>No {config.title.toLowerCase()} yet</strong><span>Use “New” to create your first CMS draft.</span></div>}
        </section>
      </div>
    </AdminDashboard>
  );
}
