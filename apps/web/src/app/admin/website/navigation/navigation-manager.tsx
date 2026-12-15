"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Copy } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { cmsRequest, type CmsRow } from "../cms-client";

type NavigationItem = CmsRow & { menuKey: "header" | "footer"; label: string; href: string; enabled: boolean; external: boolean; position: number };
type FooterSettings = { description?: string; columns?: Array<{ title: string; itemIds: string[] }>; socialLinks?: Array<{ label: string; href: string }> };

export function NavigationManager() {
  const [items, setItems] = useState<NavigationItem[]>([]);
  const [footerText, setFooterText] = useState("");
  const [socialText, setSocialText] = useState("");
  const [footerDescription, setFooterDescription] = useState("");
  const [menu, setMenu] = useState<"header" | "footer">("header");
  const [editing, setEditing] = useState<NavigationItem | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true); setError("");
    try {
      const data = await cmsRequest<{ items: NavigationItem[]; site: { footer?: FooterSettings } }>("/navigation");
      setItems(data.items);
      setFooterText(JSON.stringify(data.site.footer?.columns ?? [], null, 2));
      setSocialText(JSON.stringify(data.site.footer?.socialLinks ?? [], null, 2));
      setFooterDescription(data.site.footer?.description ?? "");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Navigation settings could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const data = await cmsRequest<{ items: NavigationItem[]; site: { footer?: FooterSettings } }>("/navigation");
        if (active) {
          setItems(data.items);
          setFooterText(JSON.stringify(data.site.footer?.columns ?? [], null, 2));
          setSocialText(JSON.stringify(data.site.footer?.socialLinks ?? [], null, 2));
          setFooterDescription(data.site.footer?.description ?? "");
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Navigation settings could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, []);

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const external = form.get("external") === "on";
    const body = { menu, label: String(form.get("label") ?? ""), href: String(form.get("href") ?? ""), position: Number(form.get("position") ?? 0), enabled: form.get("enabled") === "on", external };
    try {
      setError("");
      await cmsRequest(editing ? `/navigation/${editing.id}` : "/navigation", { method: editing ? "PATCH" : "POST", body: JSON.stringify(body) });
      setNotice("Navigation item saved."); setEditing(null); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The link could not be saved."); }
  }

  async function removeItem(item: NavigationItem) {
    if (!window.confirm(`Remove “${item.label}” from the ${item.menuKey} menu?`)) return;
    try { await cmsRequest(`/navigation/${item.id}`, { method: "DELETE" }); setItems((all) => all.filter((entry) => entry.id !== item.id)); setNotice("Navigation item removed."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The link could not be removed."); }
  }

  async function copyId(id: string) {
    try { await navigator.clipboard.writeText(id); setNotice("Navigation item ID copied."); }
    catch { setError("The browser could not copy this navigation ID."); }
  }

  async function saveFooter() {
    try {
      setError("");
      const columns = JSON.parse(footerText) as FooterSettings["columns"];
      const socialLinks = JSON.parse(socialText) as FooterSettings["socialLinks"];
      await cmsRequest("/navigation/footer", { method: "PUT", body: JSON.stringify({ description: footerDescription, columns, socialLinks }) });
      setNotice("Footer columns and social links saved as site settings.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Footer JSON must be valid."); }
  }

  return <AdminDashboard pageTitle="Navigation" requiredPermission="navigation.manage"><div className="cms-content">
    <div className="admin-page-heading"><div><p className="admin-kicker">WEBSITE STRUCTURE</p><h1>Navigation & Footer</h1><p>Manage header and footer links. External destinations must use HTTPS.</p></div></div>
    {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}{notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
    <div className="cms-two-column">
      <section className="cms-panel"><div className="cms-panel-heading"><div><p className="admin-kicker">LINKS</p><h2>{items.length} links</h2></div></div>
        {loading ? <div className="cms-loading">Loading navigation…</div> : <div className="cms-table-wrap"><table className="cms-table"><thead><tr><th>Link</th><th>Menu</th><th>Order</th><th>Actions</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><strong>{item.label}</strong><small>{item.href}{!item.enabled ? " · disabled" : ""}</small><small className="cms-record-id" title={item.id}>{item.id}</small></td><td>{item.menuKey}</td><td>{item.position}</td><td><div className="cms-row-actions"><button className="admin-icon-button" aria-label={`Copy ID for ${item.label}`} onClick={() => void copyId(item.id)} type="button"><Copy size={15} /></button><button className="admin-secondary-button" onClick={() => { setMenu(item.menuKey); setEditing(item); }} type="button">Edit</button><button className="admin-icon-button is-danger" aria-label={`Remove ${item.label}`} onClick={() => void removeItem(item)} type="button">×</button></div></td></tr>)}</tbody></table>{!items.length && <div className="cms-empty"><strong>No links yet</strong><span>Add header and footer links below.</span></div>}</div>}
      </section>
      <section className="cms-panel"><div className="cms-panel-heading"><div><p className="admin-kicker">{editing ? "EDIT LINK" : "ADD LINK"}</p><h2>{editing ? "Update navigation item" : "New navigation item"}</h2></div></div>
        <form key={editing?.id ?? "new"} className="cms-form-grid" onSubmit={(event) => void saveItem(event)}>
          <label className="cms-field"><span>Menu</span><select name="menu" value={menu} onChange={(event) => setMenu(event.target.value as "header" | "footer")}><option value="header">Header</option><option value="footer">Footer</option></select></label>
          <label className="cms-field"><span>Display order</span><input name="position" type="number" min="0" defaultValue={editing?.position ?? items.filter((item) => item.menuKey === menu).length} /></label>
          <label className="cms-field"><span>Label</span><input name="label" required defaultValue={editing?.label ?? ""} /></label>
          <label className="cms-field"><span>URL</span><input name="href" required defaultValue={editing?.href ?? ""} placeholder="/about or https://example.com" /></label>
          <label className="cms-toggle"><input type="checkbox" name="enabled" defaultChecked={editing?.enabled ?? true} /><span>Enabled</span></label>
          <label className="cms-toggle"><input type="checkbox" name="external" defaultChecked={editing?.external ?? false} /><span>External HTTPS link</span></label>
          <div className="cms-form-actions"><button className="admin-secondary-button" type="reset" onClick={() => setEditing(null)}>Clear</button><button className="admin-primary-button" type="submit">{editing ? "Save link" : "Add link"}</button></div>
        </form>
      </section>
    </div>
    <section className="cms-panel cms-footer-editor"><div className="cms-panel-heading"><div><p className="admin-kicker">FOOTER LAYOUT</p><h2>Footer columns & social links</h2><p>Enter up to three columns as JSON. Footer item IDs should refer to links from the footer menu.</p></div></div><div className="cms-form-grid">
      <label className="cms-field is-wide"><span>Footer description</span><textarea rows={2} value={footerDescription} onChange={(event) => setFooterDescription(event.target.value)} /></label>
      <label className="cms-field"><span>Columns JSON</span><textarea rows={9} value={footerText} onChange={(event) => setFooterText(event.target.value)} placeholder='[{"title":"Company","itemIds":[]}]' /></label>
      <label className="cms-field"><span>Social links JSON</span><textarea rows={9} value={socialText} onChange={(event) => setSocialText(event.target.value)} placeholder='[{"label":"LinkedIn","href":"https://…"}]' /></label>
    </div><button className="admin-primary-button" onClick={() => void saveFooter()} type="button">Save footer settings</button></section>
  </div></AdminDashboard>;
}
