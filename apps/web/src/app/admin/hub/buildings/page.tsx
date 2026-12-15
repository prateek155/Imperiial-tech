"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Boxes, Building2, Eye, Image as ImageIcon, Pencil, Plus, RefreshCw, Send, Trash2, Upload, X } from "lucide-react";
import type { CityBuildingTemplate } from "@imperiial/types";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";
import { cmsRequest } from "../../website/cms-client";

const OwnerBuildingPreview = dynamic(
  () => import("@/components/owner-building-preview").then((m) => m.OwnerBuildingPreview),
  { ssr: false, loading: () => <div className="portal-building-preview portal-building-preview-fallback">Loading 3D preview…</div> },
);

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
  previewUrl?: string | null;
  usageCount?: number;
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

const templateKeys: CityBuildingTemplate[] = [
  "startup-office",
  "corporate-midrise",
  "glass-skyscraper",
  "premium-hq",
  "innovation-campus",
];

function asBuildingTemplateKey(key: string | undefined): CityBuildingTemplate {
  return key && templateKeys.includes(key as CityBuildingTemplate) ? (key as CityBuildingTemplate) : "corporate-midrise";
}

function resolveMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".glb")) return "model/gltf-binary";
  if (lower.endsWith(".gltf")) return "model/gltf+json";
  return "";
}

function slugifyTemplateKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export default function BuildingsAdminPage() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [buildings, setBuildings] = useState<BuildingRow[]>([]);
  const [plots, setPlots] = useState<PlotRow[]>([]);
  const [startups, setStartups] = useState<StartupRow[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<Partial<TemplateRow> | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<TemplateRow | null>(null);
  const [editingBuilding, setEditingBuilding] = useState<Partial<BuildingRow> | null>(null);
  const [previewBuilding, setPreviewBuilding] = useState<BuildingRow | null>(null);
  const [templateKeyTouched, setTemplateKeyTouched] = useState(false);
  const [uploadingField, setUploadingField] = useState<"model" | "preview" | null>(null);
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

  async function uploadTemplateAsset(event: ChangeEvent<HTMLInputElement>, target: "model" | "preview") {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !editingTemplate) return;

    const mimeType = resolveMimeType(file);
    if (target === "model" && !["model/gltf-binary", "model/gltf+json"].includes(mimeType)) {
      setError("Choose a valid 3D model file (.glb or .gltf).");
      return;
    }
    if (target === "preview" && !mimeType.startsWith("image/")) {
      setError("Choose a PNG, JPEG, WebP, GIF, or AVIF preview image.");
      return;
    }
    const maxBytes = target === "model" ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(target === "model" ? "3D building models must be 25 MB or smaller." : "Preview images must be 10 MB or smaller.");
      return;
    }

    setUploadingField(target);
    setError("");
    setNotice("");
    try {
      const prepared = await cmsRequest<{ asset: { id: string; publicUrl?: string | null }; uploadUrl: string }>("/media/upload", {
        method: "POST",
        body: JSON.stringify({
          filename: file.name,
          mimeType,
          sizeBytes: file.size,
          category: target === "model" ? "city-models" : "city-previews",
        }),
      });
      const uploadResponse = await fetch(prepared.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": mimeType },
        body: file,
      });
      if (!uploadResponse.ok) {
        throw new Error("Cloudflare R2 rejected the upload. Verify R2 CORS settings and credentials.");
      }
      const verified = await cmsRequest<{ id: string; publicUrl?: string | null }>(`/media/${prepared.asset.id}/complete`, {
        method: "POST",
        body: "{}",
      });

      setEditingTemplate((current) => {
        if (!current) return current;
        return target === "model"
          ? { ...current, modelMediaId: verified.id, modelUrl: verified.publicUrl ?? prepared.asset.publicUrl ?? null }
          : { ...current, previewMediaId: verified.id, previewUrl: verified.publicUrl ?? prepared.asset.publicUrl ?? null };
      });
      setNotice(target === "model" ? `Uploaded 3D model "${file.name}". Save template to apply.` : `Uploaded preview image "${file.name}". Save template to apply.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Asset upload failed.");
    } finally {
      setUploadingField(null);
    }
  }

  function openNewTemplateModal() {
    setTemplateKeyTouched(false);
    setEditingTemplate({
      name: "",
      key: "",
      category: "Commercial",
      width: 9,
      depth: 9,
      height: 15,
      floors: 7,
      defaultColor: "#3ca8e6",
      modelMediaId: null,
      previewMediaId: null,
      isActive: true,
    });
  }

  function openEditTemplateModal(row: TemplateRow) {
    setTemplateKeyTouched(true);
    setEditingTemplate({ ...row });
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingTemplate) return;
    const payload = {
      key: (editingTemplate.key ?? "").trim(),
      name: (editingTemplate.name ?? "").trim(),
      category: (editingTemplate.category ?? "Commercial").trim() || "Commercial",
      width: Number(editingTemplate.width ?? 8),
      depth: Number(editingTemplate.depth ?? 8),
      height: Number(editingTemplate.height ?? 12),
      floors: Number(editingTemplate.floors ?? 5),
      defaultColor: (editingTemplate.defaultColor ?? "#3ca8e6").trim(),
      modelMediaId: (editingTemplate.modelMediaId ?? "").trim() || null,
      previewMediaId: (editingTemplate.previewMediaId ?? "").trim() || null,
      isActive: editingTemplate.isActive !== false,
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingTemplate.id) {
        await adminRequest(`/city/templates/${editingTemplate.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Building template updated.");
      } else {
        await adminRequest("/city/templates", { method: "POST", body: JSON.stringify(payload) });
        setNotice("New building model template listed for Startup Owners and 3D City.");
      }
      setEditingTemplate(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Template could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function removeTemplate(template: TemplateRow) {
    if (!window.confirm(`Delete building template "${template.name}"?`)) return;
    setError("");
    setNotice("");
    try {
      await adminRequest(`/city/templates/${template.id}`, { method: "DELETE" });
      setNotice("Building template removed.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Building template could not be deleted.");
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
            <p className="admin-kicker">ARCHITECTURE &amp; 3D BUILDING MODELS</p>
            <h1>Building Management</h1>
            <p>Upload custom .glb/.gltf building models, list templates for startup owners to choose from, and place buildings on plots.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
            <button className="admin-primary-button" onClick={openNewTemplateModal} type="button"><Plus size={15} /> Add building model</button>
            <button className="admin-secondary-button" onClick={() => setEditingBuilding({ plotId: plots[0]?.id ?? "", templateId: templates[0]?.id ?? "", isPublished: false })} type="button"><Building2 size={15} /> Place building</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {editingTemplate && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editingTemplate.id ? "EDIT BUILDING MODEL" : "NEW BUILDING MODEL"}</p><h2>{editingTemplate.name || "Upload & Configure Building"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditingTemplate(null)} type="button"><X size={18} /></button>
              </div>
              <div className="portal-upload-grid" style={{ marginBottom: "1rem" }}>
                <div className="portal-upload-card">
                  <div>
                    <strong><Boxes size={15} /> 3D Building File (.glb / .gltf)</strong>
                    <small>Max 25 MB. Uploaded securely to Cloudflare R2.</small>
                  </div>
                  <label className="admin-secondary-button portal-upload-trigger">
                    <Upload size={14} /> {uploadingField === "model" ? "Uploading 3D model…" : editingTemplate.modelMediaId ? "Replace .glb/.gltf" : "Upload .glb / .gltf"}
                    <input hidden accept=".glb,.gltf,model/gltf-binary,model/gltf+json" disabled={uploadingField !== null} type="file" onChange={(e) => void uploadTemplateAsset(e, "model")} />
                  </label>
                  {editingTemplate.modelUrl ? <small className="cms-status-pill is-published">GLB Ready</small> : editingTemplate.modelMediaId ? <small>Media ID linked</small> : <small>Using procedural fallback until .glb is uploaded</small>}
                </div>
                <div className="portal-upload-card">
                  <div>
                    <strong><ImageIcon size={15} /> Card Preview Image (Optional)</strong>
                    <small>Shown to startup owners when choosing buildings.</small>
                  </div>
                  <label className="admin-secondary-button portal-upload-trigger">
                    <Upload size={14} /> {uploadingField === "preview" ? "Uploading image…" : editingTemplate.previewMediaId ? "Replace preview" : "Upload thumbnail"}
                    <input hidden accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={uploadingField !== null} type="file" onChange={(e) => void uploadTemplateAsset(e, "preview")} />
                  </label>
                  {editingTemplate.previewMediaId && <small className="cms-status-pill is-published">Thumbnail linked</small>}
                </div>
              </div>

              <form className="cms-form-grid" onSubmit={(e) => void saveTemplate(e)}>
                <label className="cms-field">
                  <span>Building name *</span>
                  <input
                    required
                    value={editingTemplate.name ?? ""}
                    placeholder="Emerald Glass Tower"
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setEditingTemplate((prev) => prev ? {
                        ...prev,
                        name: nextName,
                        key: !templateKeyTouched && !prev.id ? slugifyTemplateKey(nextName) : (prev.key ?? ""),
                      } : prev);
                    }}
                  />
                </label>
                <label className="cms-field">
                  <span>Key (slug) *</span>
                  <input
                    required
                    value={editingTemplate.key ?? ""}
                    placeholder="emerald-glass-tower"
                    onChange={(e) => {
                      setTemplateKeyTouched(true);
                      const nextKey = e.target.value;
                      setEditingTemplate((prev) => prev ? { ...prev, key: nextKey } : prev);
                    }}
                  />
                </label>
                <label className="cms-field">
                  <span>Category</span>
                  <input
                    value={editingTemplate.category ?? "Commercial"}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, category: e.target.value } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>Default color</span>
                  <input
                    value={editingTemplate.defaultColor ?? "#3ca8e6"}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, defaultColor: e.target.value } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>Width (m)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={editingTemplate.width ?? 8}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, width: Number(e.target.value) } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>Depth (m)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={editingTemplate.depth ?? 8}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, depth: Number(e.target.value) } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>Height (m)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={editingTemplate.height ?? 12}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, height: Number(e.target.value) } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>Floors</span>
                  <input
                    type="number"
                    value={editingTemplate.floors ?? 5}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, floors: Number(e.target.value) } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>GLB/GLTF Media ID</span>
                  <input
                    value={editingTemplate.modelMediaId ?? ""}
                    placeholder="Auto-filled on upload, or paste Media ID"
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, modelMediaId: e.target.value || null } : prev)}
                  />
                </label>
                <label className="cms-field">
                  <span>Preview Image ID</span>
                  <input
                    value={editingTemplate.previewMediaId ?? ""}
                    placeholder="Auto-filled on upload, or paste Media ID"
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, previewMediaId: e.target.value || null } : prev)}
                  />
                </label>
                <label className="cms-toggle is-wide">
                  <input
                    type="checkbox"
                    checked={editingTemplate.isActive !== false}
                    onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, isActive: e.target.checked } : prev)}
                  />
                  <span>Active &amp; listed for Startup Owners</span>
                </label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditingTemplate(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving || uploadingField !== null} type="submit">{saving ? "Saving…" : "Save building model"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {previewTemplate && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor cms-preview" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">3D MODEL PREVIEW</p><h2>{previewTemplate.name}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setPreviewTemplate(null)} type="button"><X size={18} /></button>
              </div>
              <OwnerBuildingPreview
                color={previewTemplate.defaultColor}
                dimensions={{
                  width: previewTemplate.width,
                  depth: previewTemplate.depth,
                  height: previewTemplate.height,
                  floors: previewTemplate.floors,
                }}
                districtSlug="technology"
                modelUrl={previewTemplate.modelUrl}
                nameboardText={previewTemplate.name}
                startupName={previewTemplate.name}
                template={asBuildingTemplateKey(previewTemplate.key)}
              />
              <p className="cms-preview-meta" style={{ marginTop: "0.75rem" }}>
                Footprint: {previewTemplate.width}m × {previewTemplate.depth}m × {previewTemplate.height}m · {previewTemplate.floors} floors · {previewTemplate.modelUrl ? "Custom GLB model" : "Procedural glass mesh"}
              </p>
            </section>
          </div>
        )}

        {editingBuilding && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editingBuilding.id ? "EDIT BUILDING" : "PLACE BUILDING"}</p><h2>Building placement</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditingBuilding(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void saveBuilding(e)}>
                <label className="cms-field"><span>Plot *</span>
                  <select name="plotId" required defaultValue={editingBuilding.plotId ?? ""}>
                    {plots.map((p) => <option key={p.id} value={p.id}>{p.plotNumber}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Building Model *</span>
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
                Plot: {plotMap.get(previewBuilding.plotId) ?? previewBuilding.plotId} · Model: {templateMap.get(previewBuilding.templateId)?.name ?? "Template"} · Color: {previewBuilding.customColor ?? templateMap.get(previewBuilding.templateId)?.defaultColor}
              </p>
              <p>Status: {previewBuilding.isPublished ? "Published in live 3D city" : "Draft (hidden from public city)"}</p>
            </section>
          </div>
        )}

        <section className="cms-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">LISTED BUILDING MODELS</p><h2>Building models &amp; templates ({templates.length})</h2></div></div>
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading…</div> : (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Building Model</th><th>Dimensions</th><th>3D Asset &amp; Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {templates.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.name}</strong>
                        <small>{t.key} · {t.category}</small>
                      </td>
                      <td><span>{t.width}×{t.depth}×{t.height}m · {t.floors} floors</span></td>
                      <td>
                        <span className={`cms-status-pill ${t.isActive ? "is-published" : "is-draft"}`}>{t.isActive ? "Listed" : "Hidden"}</span>
                        <small>{t.defaultColor} · {t.modelUrl ? "Custom GLB" : "Procedural glass"}{t.usageCount ? ` · ${t.usageCount} placed` : ""}</small>
                      </td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-icon-button" title="Preview 3D model" aria-label={`Preview ${t.name}`} onClick={() => setPreviewTemplate(t)} type="button"><Eye size={15} /></button>
                          <button className="admin-icon-button" title="Edit template" aria-label={`Edit ${t.name}`} onClick={() => openEditTemplateModal(t)} type="button"><Pencil size={15} /></button>
                          {!t.isSystem && (
                            <button className="admin-icon-button is-danger" title="Delete template" aria-label={`Delete ${t.name}`} onClick={() => void removeTemplate(t)} type="button"><Trash2 size={15} /></button>
                          )}
                        </div>
                      </td>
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
                <thead><tr><th>Nameboard</th><th>Plot &amp; Model</th><th>Startup</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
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
