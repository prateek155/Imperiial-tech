"use client";

import { useEffect, useState, type FormEvent } from "react";
import { cmsRequest } from "../cms-client";

type TaxonomyItem = { id: string; name: string; slug: string };

export function BlogTaxonomyManager({ onChange }: { onChange(items: { categories: TaxonomyItem[]; tags: TaxonomyItem[] }): void }) {
  const [items, setItems] = useState<{ categories: TaxonomyItem[]; tags: TaxonomyItem[] }>({ categories: [], tags: [] });
  const [error, setError] = useState("");

  async function load() {
    try { const current = await cmsRequest<{ categories: TaxonomyItem[]; tags: TaxonomyItem[] }>("/blog/taxonomy"); setItems(current); onChange(current); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Blog taxonomy could not be loaded."); }
  }
  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const current = await cmsRequest<{ categories: TaxonomyItem[]; tags: TaxonomyItem[] }>("/blog/taxonomy");
        if (active) { setItems(current); onChange(current); }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Blog taxonomy could not be loaded.");
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [onChange]);

  async function add(event: FormEvent<HTMLFormElement>, kind: "category" | "tag") {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); const name = String(form.get("name") ?? "").trim();
    if (!name) return;
    try { await cmsRequest(`/blog/taxonomy`, { method: "POST", body: JSON.stringify({ kind, name }) }); formElement.reset(); setError(""); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The item could not be added."); }
  }

  async function remove(item: TaxonomyItem, kind: "category" | "tag") {
    if (!window.confirm(`Remove the ${kind} “${item.name}”?`)) return;
    try { await cmsRequest(`/blog/taxonomy/${kind}/${item.id}`, { method: "DELETE" }); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The item could not be removed."); }
  }

  return <section className="cms-panel cms-taxonomy-panel"><div className="cms-panel-heading"><div><p className="admin-kicker">EDITORIAL ORGANIZATION</p><h2>Categories & tags</h2><p>Categories and tags are linked to articles and appear on public blog pages.</p></div></div>
    {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
    <div className="cms-taxonomy-grid">{(["category", "tag"] as const).map((kind) => { const values = kind === "category" ? items.categories : items.tags; return <div className="cms-taxonomy-column" key={kind}><form className="cms-inline-form" onSubmit={(event) => void add(event, kind)}><label className="cms-field"><span>New {kind}</span><input name="name" required maxLength={100} /></label><button className="admin-primary-button" type="submit">Add</button></form><ul>{values.map((item) => <li key={item.id}><span><strong>{item.name}</strong><small>/{item.slug}</small></span><button className="cms-text-danger" onClick={() => void remove(item, kind)} type="button">Remove</button></li>)}</ul></div>; })}</div>
  </section>;
}
