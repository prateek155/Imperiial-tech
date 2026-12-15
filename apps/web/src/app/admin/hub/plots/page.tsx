"use client";

import { useEffect, useState, type FormEvent } from "react";
import { History, Layers, Link2, Pencil, Plus, RefreshCw, Unlink, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type District = { id: string; name: string };
type Road = { id: string; displayName: string };
type StartupRow = { id: string; name: string; applicationStatus: string };
type TemplateRow = { id: string; name: string };
type Plot = {
  id: string;
  plotNumber: string;
  districtId: string;
  roadId: string | null;
  posX: number;
  posZ: number;
  width: number;
  depth: number;
  area: number;
  rotation: number;
  status: "AVAILABLE" | "RESERVED" | "PENDING_APPROVAL" | "OCCUPIED" | "INACTIVE";
  assignedStartupId: string | null;
};
type PlotHistoryEntry = {
  id: string;
  action: string;
  previousStatus: string | null;
  nextStatus: string | null;
  notes: string;
  createdAt: string;
};

export default function PlotsAdminPage() {
  const [plots, setPlots] = useState<Plot[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [roads, setRoads] = useState<Road[]>([]);
  const [startups, setStartups] = useState<StartupRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [editing, setEditing] = useState<Partial<Plot> | null>(null);
  const [assigning, setAssigning] = useState<Plot | null>(null);
  const [historyPlot, setHistoryPlot] = useState<Plot | null>(null);
  const [historyRows, setHistoryRows] = useState<PlotHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const qs = statusFilter === "ALL" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
      const [plotRows, districtRows, roadRows, startupRows, templateRows] = await Promise.all([
        adminRequest<Plot[]>(`/city/plots${qs}`),
        adminRequest<District[]>("/city/districts"),
        adminRequest<Road[]>("/city/roads"),
        adminRequest<StartupRow[]>("/startups").catch(() => []),
        adminRequest<TemplateRow[]>("/city/templates"),
      ]);
      setPlots(plotRows);
      setDistricts(districtRows);
      setRoads(roadRows);
      setStartups(startupRows);
      setTemplates(templateRows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Plots could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const qs = statusFilter === "ALL" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
    Promise.all([
      adminRequest<Plot[]>(`/city/plots${qs}`),
      adminRequest<District[]>("/city/districts"),
      adminRequest<Road[]>("/city/roads"),
      adminRequest<StartupRow[]>("/startups").catch(() => []),
      adminRequest<TemplateRow[]>("/city/templates"),
    ])
      .then(([plotRows, districtRows, roadRows, startupRows, templateRows]) => {
        if (!active) return;
        setPlots(plotRows);
        setDistricts(districtRows);
        setRoads(roadRows);
        setStartups(startupRows);
        setTemplates(templateRows);
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Plots could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [statusFilter]);

  async function savePlot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      plotNumber: String(form.get("plotNumber") ?? "").trim(),
      districtId: String(form.get("districtId") ?? ""),
      roadId: String(form.get("roadId") ?? "").trim() || null,
      posX: Number(form.get("posX") ?? 0),
      posZ: Number(form.get("posZ") ?? 0),
      width: Number(form.get("width") ?? 12),
      depth: Number(form.get("depth") ?? 12),
      rotation: Number(form.get("rotation") ?? 0),
      status: String(form.get("status") ?? "AVAILABLE"),
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editing?.id) {
        await adminRequest(`/city/plots/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Plot updated.");
      } else {
        await adminRequest("/city/plots", { method: "POST", body: JSON.stringify(payload) });
        setNotice("Plot created.");
      }
      setEditing(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Plot could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function assignPlot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assigning) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      startupId: String(form.get("startupId") ?? ""),
      templateId: String(form.get("templateId") ?? "").trim() || undefined,
      status: String(form.get("status") ?? "OCCUPIED"),
      nameboardText: String(form.get("nameboardText") ?? "").trim() || undefined,
      publishBuilding: form.get("publishBuilding") === "on",
      notes: String(form.get("notes") ?? "").trim(),
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/city/plots/${assigning.id}/assign`, { method: "POST", body: JSON.stringify(payload) });
      setNotice(`Plot ${assigning.plotNumber} assigned.`);
      setAssigning(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Plot assignment failed.");
    } finally {
      setSaving(false);
    }
  }

  async function releasePlot(plot: Plot) {
    const label = plot.assignedStartupId ? `Release plot ${plot.plotNumber} and unassign its startup?` : `Return plot ${plot.plotNumber} to AVAILABLE?`;
    if (!window.confirm(label)) return;
    try {
      await adminRequest(`/city/plots/${plot.id}/release`, {
        method: "POST",
        body: JSON.stringify({ confirmStartupRelease: true, notes: "Released by administrator" }),
      });
      setNotice(`Plot ${plot.plotNumber} is now AVAILABLE.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Plot release failed.");
    }
  }

  async function openHistory(plot: Plot) {
    setHistoryPlot(plot);
    setHistoryRows([]);
    try {
      setHistoryRows(await adminRequest<PlotHistoryEntry[]>(`/city/plots/${plot.id}/history`));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Plot history unavailable.");
    }
  }

  const districtNames = new Map(districts.map((d) => [d.id, d.name]));
  const roadNames = new Map(roads.map((r) => [r.id, r.displayName]));
  const startupNames = new Map(startups.map((s) => [s.id, s.name]));

  return (
    <AdminDashboard pageTitle="Plot Management" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">LAND &amp; ALLOCATION</p>
            <h1>Plot Management</h1>
            <p>Manage city development plots, coordinates, startup assignments, and historical records.</p>
          </div>
          <div className="cms-toolbar">
            <select aria-label="Filter by plot status" className="cms-category-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="RESERVED">RESERVED</option>
              <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
              <option value="OCCUPIED">OCCUPIED</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
            <button className="admin-primary-button" onClick={() => setEditing({ districtId: districts[0]?.id ?? "", width: 12, depth: 12, status: "AVAILABLE" })} type="button"><Plus size={15} /> Create plot</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {editing && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editing.id ? "EDIT PLOT" : "NEW PLOT"}</p><h2>{editing.plotNumber || "Create plot"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditing(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void savePlot(e)}>
                <label className="cms-field"><span>Plot number *</span><input name="plotNumber" required defaultValue={editing.plotNumber ?? ""} placeholder="TEC-E" /></label>
                <label className="cms-field"><span>District *</span>
                  <select name="districtId" required defaultValue={editing.districtId ?? ""}>
                    {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Road</span>
                  <select name="roadId" defaultValue={editing.roadId ?? ""}>
                    <option value="">None</option>
                    {roads.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Status</span>
                  <select name="status" defaultValue={editing.status ?? "AVAILABLE"}>
                    <option value="AVAILABLE">AVAILABLE</option><option value="RESERVED">RESERVED</option>
                    <option value="PENDING_APPROVAL">PENDING_APPROVAL</option><option value="OCCUPIED">OCCUPIED</option><option value="INACTIVE">INACTIVE</option>
                  </select>
                </label>
                <label className="cms-field"><span>Position X</span><input name="posX" type="number" step="0.5" defaultValue={editing.posX ?? 0} /></label>
                <label className="cms-field"><span>Position Z</span><input name="posZ" type="number" step="0.5" defaultValue={editing.posZ ?? 0} /></label>
                <label className="cms-field"><span>Width</span><input name="width" type="number" step="0.5" defaultValue={editing.width ?? 12} /></label>
                <label className="cms-field"><span>Depth</span><input name="depth" type="number" step="0.5" defaultValue={editing.depth ?? 12} /></label>
                <label className="cms-field"><span>Rotation (radians)</span><input name="rotation" type="number" step="0.01" defaultValue={editing.rotation ?? 0} /></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditing(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save plot"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {assigning && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">ASSIGN PLOT</p><h2>Plot {assigning.plotNumber}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setAssigning(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void assignPlot(e)}>
                <label className="cms-field"><span>Startup *</span>
                  <select name="startupId" required defaultValue={assigning.assignedStartupId ?? ""}>
                    <option value="">Select startup…</option>
                    {startups.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.applicationStatus})</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Building template</span>
                  <select name="templateId" defaultValue={templates[0]?.id ?? ""}>
                    <option value="">Assign plot only</option>
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Plot status</span>
                  <select name="status" defaultValue="OCCUPIED">
                    <option value="OCCUPIED">OCCUPIED</option>
                    <option value="RESERVED">RESERVED</option>
                    <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                  </select>
                </label>
                <label className="cms-field"><span>Nameboard text</span><input name="nameboardText" placeholder="Leave blank to use startup name" /></label>
                <label className="cms-field is-wide"><span>Assignment notes</span><input name="notes" placeholder="Reason or allocation note" /></label>
                <label className="cms-toggle"><input type="checkbox" name="publishBuilding" defaultChecked /><span>Publish building immediately in 3D city</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setAssigning(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Assigning…" : "Confirm assignment"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {historyPlot && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor cms-preview" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">PLOT HISTORY</p><h2>Plot {historyPlot.plotNumber}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setHistoryPlot(null)} type="button"><X size={18} /></button>
              </div>
              {historyRows.length ? (
                <ul className="cms-recent-list">
                  {historyRows.map((entry) => (
                    <li key={entry.id}>
                      <span><strong>{entry.action}: {entry.previousStatus ?? "—"} → {entry.nextStatus ?? "—"}</strong><small>{entry.notes} · {new Date(entry.createdAt).toLocaleString()}</small></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="cms-help-note">No historical entries recorded yet for this plot.</p>}
            </section>
          </div>
        )}

        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading plots…</div>
          ) : plots.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Plot</th><th>District &amp; Road</th><th>Coords / Area</th><th>Status</th><th>Assigned Startup</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {plots.map((plot) => (
                    <tr key={plot.id}>
                      <td><strong>{plot.plotNumber}</strong></td>
                      <td><strong>{districtNames.get(plot.districtId) ?? "District"}</strong><small>{plot.roadId ? roadNames.get(plot.roadId) : "Unlinked road"}</small></td>
                      <td><span>({plot.posX}, {plot.posZ}) · {plot.area} m²</span></td>
                      <td><span className={`cms-status-pill ${plot.status === "AVAILABLE" ? "is-published" : "is-draft"}`}>{plot.status}</span></td>
                      <td>{plot.assignedStartupId ? startupNames.get(plot.assignedStartupId) ?? "Assigned" : "—"}</td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-icon-button" title="Assign startup" onClick={() => setAssigning(plot)} type="button"><Link2 size={15} /></button>
                          {(plot.assignedStartupId || plot.status !== "AVAILABLE") && (
                            <button className="admin-icon-button is-danger" title="Release plot" onClick={() => void releasePlot(plot)} type="button"><Unlink size={15} /></button>
                          )}
                          <button className="admin-icon-button" title="Plot history" onClick={() => void openHistory(plot)} type="button"><History size={15} /></button>
                          <button className="admin-icon-button" title="Edit plot" onClick={() => setEditing(plot)} type="button"><Pencil size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><Layers size={20} /><strong>No plots found</strong><span>Create plots or adjust your status filter.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
