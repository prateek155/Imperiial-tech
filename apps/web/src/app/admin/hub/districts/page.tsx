"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MapPin, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type District = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  description: string;
  symbol: string;
  accent: "blue" | "cyan" | "violet" | "green" | "amber" | "pink";
  color: string;
  imageMediaId: string | null;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  position: number;
  isActive: boolean;
};

export default function DistrictsAdminPage() {
  const [items, setItems] = useState<District[]>([]);
  const [editing, setEditing] = useState<Partial<District> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await adminRequest<District[]>("/city/districts"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Districts could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<District[]>("/city/districts")
      .then((rows) => { if (active) setItems(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Districts could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      slug: String(form.get("slug") ?? "").trim(),
      name: String(form.get("name") ?? "").trim(),
      industry: String(form.get("industry") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
      symbol: String(form.get("symbol") ?? "01").trim(),
      accent: String(form.get("accent") ?? "blue"),
      color: String(form.get("color") ?? "#3ca8e6").trim(),
      imageMediaId: String(form.get("imageMediaId") ?? "").trim() || null,
      centerX: Number(form.get("centerX") ?? 0),
      centerZ: Number(form.get("centerZ") ?? 0),
      width: Number(form.get("width") ?? 38),
      depth: Number(form.get("depth") ?? 34),
      position: Number(form.get("position") ?? 0),
      isActive: form.get("isActive") === "on",
    };

    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editing?.id) {
        await adminRequest(`/city/districts/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("District updated.");
      } else {
        await adminRequest("/city/districts", { method: "POST", body: JSON.stringify(payload) });
        setNotice("District created.");
      }
      setEditing(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "District could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: District) {
    try {
      await adminRequest(`/city/districts/${item.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !item.isActive }) });
      setNotice(item.isActive ? "District deactivated." : "District activated.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Status update failed.");
    }
  }

  async function remove(item: District) {
    if (!window.confirm(`Remove district "${item.name}"?`)) return;
    try {
      await adminRequest(`/city/districts/${item.id}`, { method: "DELETE" });
      setNotice("District removed.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "District could not be removed.");
    }
  }

  return (
    <AdminDashboard pageTitle="District Management" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">CITY TOPOLOGY</p>
            <h1>District Management</h1>
            <p>Configure city districts, visual coordinates, accents, and activation status.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
            <button className="admin-primary-button" onClick={() => setEditing({ accent: "blue", color: "#3ca8e6", width: 38, depth: 34, isActive: true, symbol: "07", position: items.length })} type="button"><Plus size={15} /> New district</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {editing && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editing.id ? "EDIT DISTRICT" : "NEW DISTRICT"}</p><h2>{editing.name || "Create district"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditing(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void save(e)}>
                <label className="cms-field"><span>Name *</span><input name="name" required defaultValue={editing.name ?? ""} /></label>
                <label className="cms-field"><span>Slug *</span><input name="slug" required defaultValue={editing.slug ?? ""} /></label>
                <label className="cms-field"><span>Industry *</span><input name="industry" required defaultValue={editing.industry ?? ""} /></label>
                <label className="cms-field"><span>Symbol</span><input name="symbol" defaultValue={editing.symbol ?? "01"} /></label>
                <label className="cms-field"><span>Accent</span>
                  <select name="accent" defaultValue={editing.accent ?? "blue"}>
                    <option value="blue">Blue</option><option value="cyan">Cyan</option><option value="violet">Violet</option>
                    <option value="green">Green</option><option value="amber">Amber</option><option value="pink">Pink</option>
                  </select>
                </label>
                <label className="cms-field"><span>Hex Color</span><input name="color" defaultValue={editing.color ?? "#3ca8e6"} /></label>
                <label className="cms-field"><span>Center X</span><input name="centerX" type="number" step="0.5" defaultValue={editing.centerX ?? 0} /></label>
                <label className="cms-field"><span>Center Z</span><input name="centerZ" type="number" step="0.5" defaultValue={editing.centerZ ?? 0} /></label>
                <label className="cms-field"><span>Width</span><input name="width" type="number" step="0.5" defaultValue={editing.width ?? 38} /></label>
                <label className="cms-field"><span>Depth</span><input name="depth" type="number" step="0.5" defaultValue={editing.depth ?? 34} /></label>
                <label className="cms-field"><span>Display order</span><input name="position" type="number" defaultValue={editing.position ?? 0} /></label>
                <label className="cms-field"><span>Image Media ID</span><input name="imageMediaId" defaultValue={editing.imageMediaId ?? ""} /></label>
                <label className="cms-field is-wide"><span>Description</span><textarea name="description" rows={3} defaultValue={editing.description ?? ""} /></label>
                <label className="cms-toggle"><input type="checkbox" name="isActive" defaultChecked={editing.isActive !== false} /><span>Active in city</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditing(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save district"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading districts…</div>
          ) : items.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>District</th><th>Coordinates</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.symbol} · {item.name}</strong><small>{item.industry} · /{item.slug}</small></td>
                      <td><span>({item.centerX}, {item.centerZ}) · {item.width}×{item.depth}</span></td>
                      <td><span className={`cms-status-pill ${item.isActive ? "is-published" : "is-draft"}`}>{item.isActive ? "Active" : "Inactive"}</span></td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-secondary-button" onClick={() => void toggleActive(item)} type="button">{item.isActive ? "Deactivate" : "Activate"}</button>
                          <button className="admin-icon-button" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)} type="button"><Pencil size={15} /></button>
                          <button className="admin-icon-button is-danger" aria-label={`Delete ${item.name}`} onClick={() => void remove(item)} type="button"><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><MapPin size={20} /><strong>No districts configured</strong><span>Run the seed script or create your first district.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
