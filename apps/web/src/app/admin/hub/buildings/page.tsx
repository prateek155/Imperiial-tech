"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Boxes, Building2, Eye, Pencil, Plus, RefreshCw, Send, Trash2, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type TemplateRow = {
  id: string;
  key: string;
  name: string;
  category: string;
  width: number;
  depth: number;
  height: number;
  floors: number;
  defaultColor: string;
  modelMediaId: string | null;
  previewMediaId: string | null;
  modelUrl?: string | null;
  isSystem: boolean;
  isActive: boolean;
};

type PlotRow = { id: string; plotNumber: string };
type StartupRow = { id: string; name: string };
type BuildingRow = {
  id: string;
  plotId: string;
  startupId: string | null;
  templateId: string;
  nameboardText: string;
  customColor: string | null;
  logoMediaId: string | null;
  isPublished: boolean;
};

export default function BuildingsAdminPage() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [buildings, setBuildings] = useState<BuildingRow[]>([]);
  const [plots, setPlots] = useState<PlotRow[]>([]);
  const [startups, setStartups] = useState<StartupRow[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<Partial<TemplateRow> | null>(null);
  const [editingBuilding, setEditingBuilding] = useState<Partial<BuildingRow> | null>(null);
  const [previewBuilding, setPreviewBuilding] = useState<BuildingRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [tRows, bRows, pRows, sRows] = await Promise.all([
        adminRequest<TemplateRow[]>("/city/templates"),
        adminRequest<BuildingRow[]>("/city/buildings"),
        adminRequest<PlotRow[]>("/city/plots"),
        adminRequest<StartupRow[]>("/startups").catch(() => []),
      ]);
      setTemplates(tRows);
      setBuildings(bRows);
      setPlots(pRows);
      setStartups(sRows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Buildings could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      adminRequest<TemplateRow[]>("/city/templates"),
      adminRequest<BuildingRow[]>("/city/buildings"),
      adminRequest<PlotRow[]>("/city/plots"),
      adminRequest<StartupRow[]>("/startups").catch(() => []),
    ])
      .then(([tRows, bRows, pRows, sRows]) => {
        if (!active) return;
        setTemplates(tRows);
        setBuildings(bRows);
        setPlots(pRows);
        setStartups(sRows);
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Buildings could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      key: String(form.get("key") ?? "").trim(),
      name: String(form.get("name") ?? "").trim(),
      category: String(form.get("category") ?? "Commercial").trim(),
      width: Number(form.get("width") ?? 8),
      depth: Number(form.get("depth") ?? 8),
      height: Number(form.get("height") ?? 12),
      floors: Number(form.get("floors") ?? 5),
      defaultColor: String(form.get("defaultColor") ?? "#3ca8e6").trim(),
      modelMediaId: String(form.get("modelMediaId") ?? "").trim() || null,
      previewMediaId: String(form.get("previewMediaId") ?? "").trim() || null,
      isActive: form.get("isActive") === "on",
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingTemplate?.id) {
        await adminRequest(`/city/templates/${editingTemplate.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Building template updated.");
      } else {
        await adminRequest("/city/templates", { method: "POST", body: JSON.stringify(payload) });
        setNotice("Building template created.");
      }
      setEditingTemplate(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Template could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function saveBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      plotId: String(form.get("plotId") ?? ""),
      startupId: String(form.get("startupId") ?? "").trim() || null,
      templateId: String(form.get("templateId") ?? ""),
      nameboardText: String(form.get("nameboardText") ?? "").trim(),
      customColor: String(form.get("customColor") ?? "").trim() || null,
      logoMediaId: String(form.get("logoMediaId") ?? "").trim() || null,
      isPublished: form.get("isPublished") === "on",
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingBuilding?.id) {
        await adminRequest(`/city/buildings/${editingBuilding.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Building updated.");
      } else {
        await adminRequest("/city/buildings", { method: "POST", body: JSON.stringify(payload) });
        setNotice("Building placed on plot.");
      }
      setEditingBuilding(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Building could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(building: BuildingRow) {
    try {
      await adminRequest(`/city/buildings/${building.id}`, { method: "PATCH", body: JSON.stringify({ isPublished: !building.isPublished }) });
      setNotice(building.isPublished ? "Building unpublished from city." : "Building published to 3D city.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Failed to update publish state.");
    }
  }

  async function removeBuilding(building: BuildingRow) {
    if (!window.confirm("Remove this building placement?")) return;
    try {
      await adminRequest(`/city/buildings/${building.id}`, { method: "DELETE" });
      setNotice("Building removed.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Building could not be removed.");
    }
  }

  const plotMap = new Map(plots.map((p) => [p.id, p.plotNumber]));
  const startupMap = new Map(startups.map((s) => [s.id, s.name]));
  const templateMap = new Map(templates.map((t) => [t.id, t]));

  return (
    <AdminDashboard pageTitle="Building Management" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">ARCHITECTURE &amp; TEMPLATES</p>
            <h1>Building Management</h1>
            <p>Configure reusable 3D building templates, GLB asset links, and plot building assignments.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
            <button className="admin-secondary-button" onClick={() => setEditingTemplate({ width: 9, depth: 9, height: 15, floors: 7, defaultColor: "#3ca8e6", isActive: true })} type="button"><Plus size={15} /> New template</button>
            <button className="admin-primary-button" onClick={() => setEditingBuilding({ plotId: plots[0]?.id ?? "", templateId: templates[0]?.id ?? "", isPublished: false })} type="button"><Plus size={15} /> Place building</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {editingTemplate && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editingTemplate.id ? "EDIT TEMPLATE" : "NEW TEMPLATE"}</p><h2>{editingTemplate.name || "Building template"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditingTemplate(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void saveTemplate(e)}>
                <label className="cms-field"><span>Template name *</span><input name="name" required defaultValue={editingTemplate.name ?? ""} /></label>
                <label className="cms-field"><span>Key (slug) *</span><input name="key" required defaultValue={editingTemplate.key ?? ""} /></label>
                <label className="cms-field"><span>Category</span><input name="category" defaultValue={editingTemplate.category ?? "Commercial"} /></label>
                <label className="cms-field"><span>Default color</span><input name="defaultColor" defaultValue={editingTemplate.defaultColor ?? "#3ca8e6"} /></label>
                <label className="cms-field"><span>Width</span><input name="width" type="number" step="0.5" defaultValue={editingTemplate.width ?? 8} /></label>
                <label className="cms-field"><span>Depth</span><input name="depth" type="number" step="0.5" defaultValue={editingTemplate.depth ?? 8} /></label>
                <label className="cms-field"><span>Height</span><input name="height" type="number" step="0.5" defaultValue={editingTemplate.height ?? 12} /></label>
                <label className="cms-field"><span>Floors</span><input name="floors" type="number" defaultValue={editingTemplate.floors ?? 5} /></label>
                <label className="cms-field"><span>GLB/GLTF Media ID</span><input name="modelMediaId" defaultValue={editingTemplate.modelMediaId ?? ""} placeholder="Paste 3D model asset ID from Media Library" /></label>
                <label className="cms-field"><span>Preview Image ID</span><input name="previewMediaId" defaultValue={editingTemplate.previewMediaId ?? ""} /></label>
                <label className="cms-toggle"><input type="checkbox" name="isActive" defaultChecked={editingTemplate.isActive !== false} /><span>Template active</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditingTemplate(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save template"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {editingBuilding && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editingBuilding.id ? "EDIT BUILDING" : "PLACE BUILDING"}</p><h2>Building configuration</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditingBuilding(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void saveBuilding(e)}>
                <label className="cms-field"><span>Plot *</span>
                  <select name="plotId" required defaultValue={editingBuilding.plotId ?? ""}>
                    {plots.map((p) => <option key={p.id} value={p.id}>{p.plotNumber}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Template *</span>
                  <select name="templateId" required defaultValue={editingBuilding.templateId ?? ""}>
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Assigned Startup</span>
                  <select name="startupId" defaultValue={editingBuilding.startupId ?? ""}>
                    <option value="">Unassigned structure</option>
                    {startups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Nameboard text</span><input name="nameboardText" defaultValue={editingBuilding.nameboardText ?? ""} /></label>
                <label className="cms-field"><span>Custom Hex Color</span><input name="customColor" defaultValue={editingBuilding.customColor ?? ""} placeholder="#3ca8e6" /></label>
                <label className="cms-field"><span>Logo Media ID</span><input name="logoMediaId" defaultValue={editingBuilding.logoMediaId ?? ""} /></label>
                <label className="cms-toggle"><input type="checkbox" name="isPublished" defaultChecked={Boolean(editingBuilding.isPublished)} /><span>Published in public 3D city</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditingBuilding(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save building"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {previewBuilding && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor cms-preview" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">BUILDING PREVIEW</p><h2>{previewBuilding.nameboardText || "Building"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setPreviewBuilding(null)} type="button"><X size={18} /></button>
              </div>
              <p className="cms-preview-meta">
                Plot: {plotMap.get(previewBuilding.plotId) ?? previewBuilding.plotId} · Template: {templateMap.get(previewBuilding.templateId)?.name ?? "Template"} · Color: {previewBuilding.customColor ?? templateMap.get(previewBuilding.templateId)?.defaultColor}
              </p>
              <p>Status: {previewBuilding.isPublished ? "Published in live 3D city" : "Draft (hidden from public city)"}</p>
            </section>
          </div>
        )}

        <section className="cms-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">REUSABLE TEMPLATES</p><h2>Building templates ({templates.length})</h2></div></div>
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading…</div> : (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Template</th><th>Dimensions</th><th>Color &amp; Model</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {templates.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.name}</strong><small>{t.key} · {t.category}</small></td>
                      <td><span>{t.width}×{t.depth}×{t.height} · {t.floors} floors</span></td>
                      <td><span>{t.defaultColor} · {t.modelUrl ? "GLB attached" : "Procedural mesh"}</span></td>
                      <td><button className="admin-icon-button" aria-label={`Edit ${t.name}`} onClick={() => setEditingTemplate(t)} type="button"><Pencil size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="cms-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">CITY PLACEMENTS</p><h2>Placed buildings ({buildings.length})</h2></div></div>
          {buildings.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Nameboard</th><th>Plot &amp; Template</th><th>Startup</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {buildings.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.nameboardText || "Unlabeled building"}</strong></td>
                      <td><span>Plot {plotMap.get(b.plotId) ?? "—"} · {templateMap.get(b.templateId)?.name ?? "Template"}</span></td>
                      <td>{b.startupId ? startupMap.get(b.startupId) ?? "Assigned" : "—"}</td>
                      <td><span className={`cms-status-pill ${b.isPublished ? "is-published" : "is-draft"}`}>{b.isPublished ? "Published" : "Draft"}</span></td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-icon-button" onClick={() => setPreviewBuilding(b)} type="button"><Eye size={15} /></button>
                          <button className="admin-icon-button" onClick={() => setEditingBuilding(b)} type="button"><Pencil size={15} /></button>
                          <button className="admin-icon-button" title={b.isPublished ? "Unpublish" : "Publish"} onClick={() => void togglePublish(b)} type="button"><Send size={15} /></button>
                          <button className="admin-icon-button is-danger" onClick={() => void removeBuilding(b)} type="button"><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><Building2 size={20} /><strong>No buildings placed yet</strong><span><Boxes size={13} /> Assign a plot or place a building from a template.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
