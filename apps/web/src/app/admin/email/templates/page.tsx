"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Eye, FileText, RefreshCw, RotateCcw, Save, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type TemplateItem = {
  key: string;
  eventName: string;
  label: string;
  audience: string;
  description: string;
  requiredVars: string[];
  sampleVars: Record<string, string>;
  enabled: boolean;
  subject: string;
  preheader: string;
  heading: string;
  bodyText: string;
  ctaLabel: string;
  hasOverride: boolean;
};

type PreviewResult = {
  valid: boolean;
  missingVariables: string[];
  subject: string;
  html: string;
  text: string;
};

export default function AdminEmailTemplatesPage() {
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [editing, setEditing] = useState<TemplateItem | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function reload() {
    setLoading(true);
    setError("");
    void adminRequest<TemplateItem[]>("/email/templates")
      .then(setItems)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Templates unavailable."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    let active = true;
    adminRequest<TemplateItem[]>("/email/templates")
      .then((res) => { if (active) setItems(res); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Templates unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function openPreview(item: TemplateItem) {
    setError("");
    try {
      const rendered = await adminRequest<PreviewResult>(`/email/templates/${item.key}/preview`, {
        method: "POST",
        body: JSON.stringify({ variables: item.sampleVars }),
      });
      setPreview(rendered);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Preview failed.");
    }
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      enabled: form.get("enabled") === "on",
      subject: String(form.get("subject") ?? "").trim(),
      preheader: String(form.get("preheader") ?? "").trim(),
      heading: String(form.get("heading") ?? "").trim(),
      bodyText: String(form.get("bodyText") ?? "").trim(),
      ctaLabel: String(form.get("ctaLabel") ?? "").trim(),
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/email/templates/${editing.key}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setNotice(`Template "${editing.label}" updated.`);
      setEditing(null);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Template update failed.");
    } finally {
      setSaving(false);
    }
  }

  async function resetTemplate(item: TemplateItem) {
    if (!window.confirm(`Reset "${item.label}" back to default copy?`)) return;
    setError("");
    setNotice("");
    try {
      await adminRequest(`/email/templates/${item.key}/reset`, { method: "POST", body: "{}" });
      setNotice(`Template "${item.label}" restored to default.`);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Reset failed.");
    }
  }

  return (
    <AdminDashboard pageTitle="Email Templates" requiredPermission="settings.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">TEMPLATES &amp; BRANDING</p>
            <h1>Transactional Email Templates</h1>
            <p>Customize subjects, headings, copy, and toggle templates while keeping HTML escaping enforced.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={reload} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>

        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {editing && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div>
                  <p className="admin-kicker">{editing.eventName.toUpperCase()}</p>
                  <h2>Edit {editing.label}</h2>
                </div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setEditing(null)} type="button"><X size={18} /></button>
              </div>
              <p className="cms-help-note">
                Allowed variables: {editing.requiredVars.map((v) => `{{${v}}}`).join(", ")}. User values are HTML-escaped automatically.
              </p>
              <form className="cms-form-grid" onSubmit={(e) => void saveTemplate(e)}>
                <label className="cms-toggle is-wide"><input type="checkbox" name="enabled" defaultChecked={editing.enabled} /><span>Template enabled</span></label>
                <label className="cms-field is-wide"><span>Subject *</span><input name="subject" defaultValue={editing.subject} required /></label>
                <label className="cms-field is-wide"><span>Preheader</span><input name="preheader" defaultValue={editing.preheader} /></label>
                <label className="cms-field is-wide"><span>Heading *</span><input name="heading" defaultValue={editing.heading} required /></label>
                <label className="cms-field is-wide"><span>Body Copy (separate paragraphs with blank lines) *</span><textarea name="bodyText" rows={5} defaultValue={editing.bodyText} required /></label>
                <label className="cms-field"><span>CTA Button Label *</span><input name="ctaLabel" defaultValue={editing.ctaLabel} required /></label>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => setEditing(null)} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit"><Save size={15} /> {saving ? "Saving…" : "Save Template"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        {preview && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor cms-preview" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div>
                  <p className="admin-kicker">SAFE SANDBOXED PREVIEW</p>
                  <h2>{preview.subject}</h2>
                </div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => setPreview(null)} type="button"><X size={18} /></button>
              </div>
              <iframe
                title="Email HTML preview"
                sandbox=""
                srcDoc={preview.html}
                style={{ width: "100%", height: "440px", border: "1px solid #243148", borderRadius: "6px", background: "#080d18" }}
              />
              <pre className="cms-preview-section" style={{ marginTop: "0.75rem", whiteSpace: "pre-wrap" }}>{preview.text}</pre>
            </section>
          </div>
        )}

        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading templates…</div>
          ) : (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead>
                  <tr><th>Template</th><th>Audience</th><th>Subject</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.key}>
                      <td>
                        <strong>{item.label}</strong>
                        <small>{item.eventName} · {item.hasOverride ? "Customized" : "Default"}</small>
                      </td>
                      <td>{item.audience}</td>
                      <td><strong>{item.subject}</strong><small>{item.description}</small></td>
                      <td><span className={`cms-status-pill ${item.enabled ? "is-published" : "is-draft"}`}>{item.enabled ? "Enabled" : "Disabled"}</span></td>
                      <td>
                        <div className="cms-row-actions">
                          <button className="admin-icon-button" title="Preview" onClick={() => void openPreview(item)} type="button"><Eye size={15} /></button>
                          <button className="admin-icon-button" title="Edit template" onClick={() => setEditing(item)} type="button"><FileText size={15} /></button>
                          {item.hasOverride && (
                            <button className="admin-icon-button is-danger" title="Reset to default" onClick={() => void resetTemplate(item)} type="button"><RotateCcw size={15} /></button>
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
      </div>
    </AdminDashboard>
  );
}
