"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Building2, CheckCircle2, Globe2, Palette, PauseCircle, RefreshCw, Rocket, Search, ShieldCheck, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type StartupItem = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  industry: string;
  websiteUrl: string | null;
  applicationStatus: "PENDING" | "INFO_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED";
  reviewNotes: string;
  requestedDistrictSlug: string | null;
  requestedPlotNotes: string;
  requestedTemplateId?: string | null;
  verified: boolean;
  isPublished: boolean;
  owner: { id: string; email: string; displayName: string | null } | null;
  plot: { id: string; plotNumber: string; status: string } | null;
  building: {
    id: string;
    templateId?: string;
    nameboardText: string;
    customColor?: string | null;
    customConfig?: {
      reviewStatus?: string;
      pendingReview?: {
        nameboardText?: string;
        customColor?: string | null;
        logoMediaId?: string | null;
        submittedAt?: string;
      };
    } | null;
    isPublished: boolean;
  } | null;
  createdAt: string;
};

type PlotOption = { id: string; plotNumber: string; status: string };
type TemplateOption = { id: string; name: string };

export function StartupsManager({ mode }: { mode: "all" | "applications" }) {
  const [items, setItems] = useState<StartupItem[]>([]);
  const [plots, setPlots] = useState<PlotOption[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(mode === "applications" ? "PENDING" : "ALL");
  const [reviewTarget, setReviewTarget] = useState<StartupItem | null>(null);
  const [allocateTarget, setAllocateTarget] = useState<StartupItem | null>(null);
  const [buildingReviewTarget, setBuildingReviewTarget] = useState<StartupItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      const [startupRows, plotRows, templateRows] = await Promise.all([
        adminRequest<StartupItem[]>(`/startups?${params.toString()}`),
        adminRequest<PlotOption[]>("/city/plots").catch(() => []),
        adminRequest<TemplateOption[]>("/city/templates").catch(() => []),
      ]);
      setItems(startupRows);
      setPlots(plotRows);
      setTemplates(templateRows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Startups could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    Promise.all([
      adminRequest<StartupItem[]>(`/startups?${params.toString()}`),
      adminRequest<PlotOption[]>("/city/plots").catch(() => []),
      adminRequest<TemplateOption[]>("/city/templates").catch(() => []),
    ])
      .then(([startupRows, plotRows, templateRows]) => {
        if (!active) return;
        setItems(startupRows);
        setPlots(plotRows);
        setTemplates(templateRows);
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Startups could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [statusFilter]);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      decision: String(form.get("decision") ?? "APPROVED"),
      reviewNotes: String(form.get("reviewNotes") ?? "").trim(),
      verified: form.get("verified") === "on",
      publishNow: form.get("publishNow") === "on",
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/startups/${reviewTarget.id}/review`, { method: "POST", body: JSON.stringify(payload) });
      setNotice(`Application updated to ${payload.decision}.`);
      setReviewTarget(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Review failed.");
    } finally {
      setSaving(false);
    }
  }

  async function submitAllocate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allocateTarget) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      plotId: String(form.get("plotId") ?? ""),
      templateId: String(form.get("templateId") ?? ""),
      nameboardText: String(form.get("nameboardText") ?? "").trim() || allocateTarget.name,
      customColor: String(form.get("customColor") ?? "").trim() || null,
      publishBuilding: form.get("publishBuilding") === "on",
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/startups/${allocateTarget.id}/allocate`, { method: "POST", body: JSON.stringify(payload) });
      setNotice(`Allocated city plot & building to ${allocateTarget.name}.`);
      setAllocateTarget(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Allocation failed.");
    } finally {
      setSaving(false);
    }
  }

  async function submitBuildingReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!buildingReviewTarget) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      decision: String(form.get("decision") ?? "APPROVED") as "APPROVED" | "REJECTED",
      notes: String(form.get("notes") ?? "").trim(),
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/startups/${buildingReviewTarget.id}/building-review`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setNotice(`Building customization ${payload.decision.toLowerCase()} for ${buildingReviewTarget.name}.`);
      setBuildingReviewTarget(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Building review failed.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(item: StartupItem) {
    try {
      await adminRequest(`/startups/${item.id}/${item.isPublished ? "unpublish" : "publish"}`, { method: "POST", body: "{}" });
      setNotice(item.isPublished ? "Startup unpublished." : "Startup published publicly.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Publish action failed.");
    }
  }

  async function toggleSuspend(item: StartupItem) {
    const action = item.applicationStatus === "SUSPENDED" ? "REACTIVATE" : "SUSPEND";
    if (action === "SUSPEND" && !window.confirm(`Suspend ${item.name}? This hides its public profile.`)) return;
    try {
      await adminRequest(`/startups/${item.id}/status`, { method: "POST", body: JSON.stringify({ action }) });
      setNotice(action === "SUSPEND" ? "Startup suspended." : "Startup reactivated.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Status update failed.");
    }
  }

  return (
    <AdminDashboard
      pageTitle={mode === "applications" ? "Startup Applications" : "Startup Management"}
      requiredPermission={mode === "applications" ? "verification.read" : "startups.read"}
    >
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">ECOSYSTEM GOVERNANCE</p>
            <h1>{mode === "applications" ? "Startup Applications" : "Startup Management"}</h1>
            <p>Review applications, verify companies, assign city plots/buildings, and publish profiles.</p>
          </div>
          <div className="cms-toolbar">
            <select aria-label="Filter by status" className="cms-category-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="INFO_REQUESTED">Info requested</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {reviewTarget && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">APPLICATION REVIEW</p><h2>{reviewTarget.name}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setReviewTarget(null)} type="button"><X size={18} /></button>
              </div>
              <p className="cms-help-note">Owner: {reviewTarget.owner?.email ?? "—"} · Requested district: {reviewTarget.requestedDistrictSlug ?? "Any"} · Notes: {reviewTarget.requestedPlotNotes || "None"}</p>
              <form className="cms-form-grid" onSubmit={(e) => void submitReview(e)}>
                <label className="cms-field"><span>Decision</span>
                  <select name="decision" defaultValue="APPROVED">
                    <option value="APPROVED">Approve</option>
                    <option value="INFO_REQUESTED">Request more information</option>
                    <option value="REJECTED">Reject</option>
                  </select>
                </label>
                <label className="cms-field is-wide"><span>Review notes (visible to owner)</span><textarea name="reviewNotes" rows={3} defaultValue={reviewTarget.reviewNotes} /></label>
                <label className="cms-toggle"><input type="checkbox" name="verified" defaultChecked={reviewTarget.verified} /><span>Mark startup as verified</span></label>
                <label className="cms-toggle"><input type="checkbox" name="publishNow" defaultChecked={reviewTarget.isPublished} /><span>Publish profile on approval</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setReviewTarget(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Submit decision"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {allocateTarget && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">CITY ALLOCATION</p><h2>Assign Plot &amp; Building — {allocateTarget.name}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setAllocateTarget(null)} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void submitAllocate(e)}>
                {allocateTarget.requestedTemplateId && (
                  <p className="cms-help-note is-wide">
                    Owner selected building model: <strong>{templates.find((t) => t.id === allocateTarget.requestedTemplateId)?.name ?? allocateTarget.requestedTemplateId}</strong>
                  </p>
                )}
                <label className="cms-field"><span>Available Plot *</span>
                  <select name="plotId" required defaultValue={allocateTarget.plot?.id ?? ""}>
                    <option value="">Select plot…</option>
                    {plots.filter((p) => p.status === "AVAILABLE" || p.id === allocateTarget.plot?.id).map((p) => (
                      <option key={p.id} value={p.id}>{p.plotNumber} ({p.status})</option>
                    ))}
                  </select>
                </label>
                <label className="cms-field"><span>Building Model *</span>
                  <select
                    name="templateId"
                    required
                    defaultValue={allocateTarget.requestedTemplateId ?? allocateTarget.building?.templateId ?? templates[0]?.id ?? ""}
                  >
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label className="cms-field"><span>Nameboard Text</span><input name="nameboardText" defaultValue={allocateTarget.building?.nameboardText || allocateTarget.name} /></label>
                <label className="cms-field"><span>Custom Hex Color</span><input name="customColor" placeholder="#3ca8e6" /></label>
                <label className="cms-toggle"><input type="checkbox" name="publishBuilding" defaultChecked /><span>Publish building in 3D city</span></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setAllocateTarget(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Allocating…" : "Allocate to city"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {buildingReviewTarget && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">BUILDING CUSTOMIZATION REVIEW</p><h2>{buildingReviewTarget.name}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setBuildingReviewTarget(null)} type="button"><X size={18} /></button>
              </div>
              <p className="cms-help-note">
                Current nameboard: <strong>{buildingReviewTarget.building?.nameboardText ?? "—"}</strong> ·
                Pending nameboard: <strong>{buildingReviewTarget.building?.customConfig?.pendingReview?.nameboardText ?? "No pending edit"}</strong> ·
                Pending color: <code>{buildingReviewTarget.building?.customConfig?.pendingReview?.customColor ?? "Unchanged"}</code>
              </p>
              <form className="cms-form-grid" onSubmit={(e) => void submitBuildingReview(e)}>
                <label className="cms-field"><span>Decision</span>
                  <select name="decision" defaultValue="APPROVED">
                    <option value="APPROVED">Approve &amp; Publish Building</option>
                    <option value="REJECTED">Reject Pending Customization</option>
                  </select>
                </label>
                <label className="cms-field is-wide"><span>Review notes (optional)</span><textarea name="notes" rows={3} /></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setBuildingReviewTarget(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Submit building review"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        <section className="cms-panel">
          <div className="cms-media-tools">
            <label><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void load(); }} placeholder="Search startup name or tagline" /></label>
            <button className="admin-secondary-button" onClick={() => void load()} type="button">Search</button>
          </div>
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading startups…</div>
          ) : items.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Startup</th><th>Owner &amp; District</th><th>City Allocation</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name} {item.verified && <BadgeCheck size={13} />}</strong>
                        <small>{item.industry} · /{item.slug}</small>
                      </td>
                      <td>
                        <strong>{item.owner?.email ?? "—"}</strong>
                        <small>Requested: {item.requestedDistrictSlug ?? "Any"}</small>
                      </td>
                      <td>
                        {item.plot ? (
                          <span>
                            Plot {item.plot.plotNumber} · {item.building?.isPublished ? "3D live" : "Draft building"}
                            {item.building?.customConfig?.reviewStatus === "PENDING_REVIEW" ? " · Customization pending" : ""}
                          </span>
                        ) : <span>No plot assigned</span>}
                      </td>
                      <td>
                        <span className={`cms-status-pill ${item.applicationStatus === "APPROVED" ? "is-published" : "is-draft"}`}>{item.applicationStatus}</span>
                        <small>{item.isPublished ? "Publicly visible" : "Private"}</small>
                      </td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-icon-button" title="Review application" onClick={() => setReviewTarget(item)} type="button"><ShieldCheck size={15} /></button>
                          <button className="admin-icon-button" title="Assign plot & building" onClick={() => setAllocateTarget(item)} type="button"><Building2 size={15} /></button>
                          {item.building && (
                            <button className="admin-icon-button" title="Review building customization" onClick={() => setBuildingReviewTarget(item)} type="button"><Palette size={15} /></button>
                          )}
                          <button className="admin-icon-button" title={item.isPublished ? "Unpublish" : "Publish"} onClick={() => void togglePublish(item)} type="button"><Globe2 size={15} /></button>
                          <button className="admin-icon-button is-danger" title={item.applicationStatus === "SUSPENDED" ? "Reactivate" : "Suspend"} onClick={() => void toggleSuspend(item)} type="button">
                            {item.applicationStatus === "SUSPENDED" ? <CheckCircle2 size={15} /> : <PauseCircle size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><Rocket size={20} /><strong>No startup records match</strong><span>Applications submitted via the Startup Owner Portal will appear here.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
