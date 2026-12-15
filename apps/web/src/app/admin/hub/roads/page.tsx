"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, RefreshCw, Route, Trash2, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type District = { id: string; name: string };
type Road = {
  id: string;
  slug: string;
  name: string;
  displayName: string;
  districtId: string | null;
  roadType: string;
  posX: number;
  posZ: number;
  width: number;
  length: number;
  rotation: number;
  position: number;
  isActive: boolean;
};

export default function RoadsAdminPage() {
  const [roads, setRoads] = useState<Road[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [editing, setEditing] = useState<Partial<Road> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [roadRows, districtRows] = await Promise.all([
        adminRequest<Road[]>("/city/roads"),
        adminRequest<District[]>("/city/districts"),
      ]);
      setRoads(roadRows);
      setDistricts(districtRows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Roads could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      adminRequest<Road[]>("/city/roads"),
      adminRequest<District[]>("/city/districts"),
    ])
      .then(([roadRows, districtRows]) => {
        if (active) { setRoads(roadRows); setDistricts(districtRows); }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Roads could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      slug: String(form.get("slug") ?? "").trim(),
      name: String(form.get("name") ?? "").trim(),
      displayName: String(form.get("displayName") ?? "").trim(),
      districtId: String(form.get("districtId") ?? "").trim() || null,
      roadType: String(form.get("roadType") ?? "avenue"),
      posX: Number(form.get("posX") ?? 0),
      posZ: Number(form.get("posZ") ?? 0),
      width: Number(form.get("width") ?? 6),
      length: Number(form.get("length") ?? 40),
      rotation: Number(form.get("rotation") ?? 0),
      position: Number(form.get("position") ?? 0),
      isActive: form.get("isActive") === "on",
    };

    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editing?.id) {
        await adminRequest(`/city/roads/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Road updated.");
      } else {
        await adminRequest("/city/roads", { method: "POST", body: JSON.stringify(payload) });
        setNotice("Road created.");
      }
      setEditing(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Road could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: Road) {
    if (!window.confirm(`Remove road "${item.displayName}"?`)) return;
    try {
      await adminRequest(`/city/roads/${item.id}`, { method: "DELETE" });
      setNotice("Road removed.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Road could not be removed.");
    }
  }

  const districtNames = new Map(districts.map((d) => [d.id, d.name]));

  return (
    <AdminDashboard pageTitle="Road Management" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">CITY INFRASTRUCTURE</p>
            <h1>Road Management</h1>
            <p>Manage named avenues, boulevards, and streets rendered in the 3D city.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
            <button className="admin-primary-button" onClick={() => setEditing({ roadType: "avenue", width: 6, length: 40, rotation: 0, isActive: true, position: roads.length })} type="button"><Plus size={15} /> Add road</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {editing && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editing.id ? "EDIT ROAD" : "NEW ROAD"}</p><h2>{editing.displayName || "Create road"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditing(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void save(e)}>
                <label className="cms-field"><span>Internal name *</span><input name="name" required defaultValue={editing.name ?? ""} /></label>
                <label className="cms-field"><span>Display name *</span><input name="displayName" required defaultValue={editing.displayName ?? ""} /></label>
                <label className="cms-field"><span>Slug *</span><input name="slug" required defaultValue={editing.slug ?? ""} /></label>
                <label className="cms-field"><span>Road type</span>
                  <select name="roadType" defaultValue={editing.roadType ?? "avenue"}>
                    <option value="avenue">Avenue</option><option value="boulevard">Boulevard</option>
                    <option value="street">Street</option><option value="way">Way</option><option value="parkway">Parkway</option>
                  </select>
                </label>
                <label className="cms-field"><span>District</span>
                  <select name="districtId" defaultValue={editing.districtId ?? ""}>
                    <option value="">City-wide / Cross-district</option>
                    {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Display order</span><input name="position" type="number" defaultValue={editing.position ?? 0} /></label>
                <label className="cms-field"><span>Position X</span><input name="posX" type="number" step="0.5" defaultValue={editing.posX ?? 0} /></label>
                <label className="cms-field"><span>Position Z</span><input name="posZ" type="number" step="0.5" defaultValue={editing.posZ ?? 0} /></label>
                <label className="cms-field"><span>Width</span><input name="width" type="number" step="0.5" defaultValue={editing.width ?? 6} /></label>
                <label className="cms-field"><span>Length</span><input name="length" type="number" step="0.5" defaultValue={editing.length ?? 40} /></label>
                <label className="cms-field"><span>Rotation (radians)</span><input name="rotation" type="number" step="0.01" defaultValue={editing.rotation ?? 0} /></label>
                <label className="cms-toggle"><input type="checkbox" name="isActive" defaultChecked={editing.isActive !== false} /><span>Active road</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditing(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save road"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading roads…</div>
          ) : roads.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Road</th><th>District</th><th>Dimensions</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {roads.map((road) => (
                    <tr key={road.id}>
                      <td><strong>{road.displayName}</strong><small>{road.roadType} · /{road.slug}</small></td>
                      <td>{road.districtId ? districtNames.get(road.districtId) ?? "District" : "City-wide"}</td>
                      <td><span>({road.posX}, {road.posZ}) · {road.width}×{road.length}</span></td>
                      <td><span className={`cms-status-pill ${road.isActive ? "is-published" : "is-draft"}`}>{road.isActive ? "Active" : "Inactive"}</span></td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-icon-button" aria-label={`Edit ${road.displayName}`} onClick={() => setEditing(road)} type="button"><Pencil size={15} /></button>
                          <button className="admin-icon-button is-danger" aria-label={`Delete ${road.displayName}`} onClick={() => void remove(road)} type="button"><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><Route size={20} /><strong>No roads configured</strong><span>Add a named road to populate the city network.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
