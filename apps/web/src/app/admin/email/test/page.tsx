"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Eye, Send } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type TemplateItem = {
  key: string;
  label: string;
  sampleVars: Record<string, string>;
};

type PreviewResult = {
  valid: boolean;
  missingVariables: string[];
  subject: string;
  html: string;
  text: string;
};

export default function AdminEmailTestPage() {
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [selectedKey, setSelectedKey] = useState("welcome");
  const [to, setTo] = useState("");
  const [varsJson, setVarsJson] = useState("{}");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    adminRequest<TemplateItem[]>("/email/templates")
      .then((list) => {
        if (!active) return;
        setTemplates(list);
        if (list[0]) {
          setSelectedKey(list[0].key);
          setVarsJson(JSON.stringify(list[0].sampleVars, null, 2));
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load templates."); });
    return () => { active = false; };
  }, []);

  function onSelectTemplate(key: string) {
    setSelectedKey(key);
    const tpl = templates.find((item) => item.key === key);
    if (tpl) setVarsJson(JSON.stringify(tpl.sampleVars, null, 2));
    setPreview(null);
  }

  function parseVariables(): Record<string, string> {
    const raw = JSON.parse(varsJson) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = String(v ?? "");
    return out;
  }

  async function generatePreview() {
    setError("");
    setNotice("");
    try {
      const variables = parseVariables();
      const rendered = await adminRequest<PreviewResult>(`/email/templates/${selectedKey}/preview`, {
        method: "POST",
        body: JSON.stringify({ variables }),
      });
      setPreview(rendered);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Preview generation failed.");
    }
  }

  async function sendTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const variables = parseVariables();
      await adminRequest(`/email/test-send`, {
        method: "POST",
        body: JSON.stringify({ templateKey: selectedKey, to: to.trim(), variables }),
      });
      setNotice(`Test email sent to ${to.trim()} via Resend.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Test email send failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDashboard pageTitle="Test Email Tool" requiredPermission="settings.manage">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">VERIFICATION TOOL</p>
            <h1>Test Email Sending &amp; Preview</h1>
            <p>Preview rendered HTML/plain-text emails safely and dispatch a real test message when Resend is configured.</p>
          </div>
        </div>

        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        <div className="cms-two-column">
          <form className="cms-panel" onSubmit={(e) => void sendTest(e)}>
            <div className="cms-form-grid">
              <label className="cms-field is-wide">
                <span>Template</span>
                <select value={selectedKey} onChange={(e) => onSelectTemplate(e.target.value)}>
                  {templates.map((tpl) => <option key={tpl.key} value={tpl.key}>{tpl.label} ({tpl.key})</option>)}
                </select>
              </label>
              <label className="cms-field is-wide">
                <span>Test Recipient Email *</span>
                <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@imperiial.tech" required />
              </label>
              <label className="cms-field is-wide">
                <span>Template Variables (JSON)</span>
                <textarea rows={9} value={varsJson} onChange={(e) => setVarsJson(e.target.value)} />
              </label>
              <div className="cms-form-actions">
                <button className="admin-secondary-button" onClick={() => void generatePreview()} type="button">
                  <Eye size={15} /> Preview
                </button>
                <button className="admin-primary-button" disabled={busy} type="submit">
                  <Send size={15} /> {busy ? "Sending…" : "Send Test Email"}
                </button>
              </div>
            </div>
          </form>

          <section className="cms-panel">
            <div className="cms-panel-heading">
              <div>
                <p className="admin-kicker">RENDERED OUTPUT</p>
                <h2>{preview ? preview.subject : "Select Preview"}</h2>
              </div>
            </div>
            {preview ? (
              <>
                <iframe
                  title="Rendered test email"
                  sandbox=""
                  srcDoc={preview.html}
                  style={{ width: "100%", height: "380px", border: "1px solid #243148", borderRadius: "6px", background: "#080d18" }}
                />
                <pre className="cms-preview-section" style={{ marginTop: "0.75rem", whiteSpace: "pre-wrap" }}>{preview.text}</pre>
              </>
            ) : (
              <div className="cms-empty"><Eye size={20} /><strong>No preview generated yet</strong><span>Click Preview to inspect the HTML and plain-text output.</span></div>
            )}
          </section>
        </div>
      </div>
    </AdminDashboard>
  );
}
