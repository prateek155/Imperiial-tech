"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type EmailSettingsData = {
  enabled: boolean;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  adminRecipients: string[];
  preferences: Record<string, boolean>;
  providerConfigured: boolean;
  webhookConfigured: boolean;
};

type TemplateMeta = { key: string; label: string; audience: string };

export default function AdminEmailSettingsPage() {
  const [settings, setSettings] = useState<EmailSettingsData | null>(null);
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [fromName, setFromName] = useState("");
  const [fromAddress, setFromAddress] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [recipientsText, setRecipientsText] = useState("");
  const [preferences, setPreferences] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function applySettings(s: EmailSettingsData) {
    setSettings(s);
    setEnabled(s.enabled);
    setFromName(s.fromName);
    setFromAddress(s.fromAddress);
    setReplyTo(s.replyTo);
    setRecipientsText(s.adminRecipients.join(", "));
    setPreferences(s.preferences);
  }

  function reload() {
    setLoading(true);
    setError("");
    void Promise.all([
      adminRequest<EmailSettingsData>("/email/settings"),
      adminRequest<TemplateMeta[]>("/email/templates"),
    ])
      .then(([s, tpls]) => {
        applySettings(s);
        setTemplates(tpls);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Settings unavailable."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      adminRequest<EmailSettingsData>("/email/settings"),
      adminRequest<TemplateMeta[]>("/email/templates"),
    ])
      .then(([s, tpls]) => {
        if (!active) return;
        applySettings(s);
        setTemplates(tpls);
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Settings unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const adminRecipients = recipientsText.split(",").map((s) => s.trim()).filter(Boolean);
    try {
      const updated = await adminRequest<EmailSettingsData>("/email/settings", {
        method: "PATCH",
        body: JSON.stringify({
          enabled,
          fromName: fromName.trim(),
          fromAddress: fromAddress.trim(),
          replyTo: replyTo.trim(),
          adminRecipients,
          preferences,
        }),
      });
      applySettings(updated);
      setNotice("Email settings and notification preferences saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update email settings.");
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setError("");
    setNotice("");
    try {
      const res = await adminRequest<{ ok: boolean; detail: string }>("/email/settings/test-connection", {
        method: "POST",
        body: "{}",
      });
      setNotice(res.detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Resend connection check failed.");
    }
  }

  return (
    <AdminDashboard pageTitle="Email Settings" requiredPermission="settings.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">PROVIDER &amp; PREFERENCES</p>
            <h1>Email Settings</h1>
            <p>Configure sender identity, support reply-to address, admin alert recipients, and per-event toggles.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={() => void testConnection()} type="button"><CheckCircle2 size={15} /> Test Provider</button>
            <button className="admin-secondary-button" onClick={reload} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>

        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {loading ? (
          <div className="cms-loading"><span className="admin-gate-spinner" /> Loading email settings…</div>
        ) : settings ? (
          <form className="cms-panel" onSubmit={(e) => void save(e)}>
            <div className="cms-form-grid">
              <div className="portal-verify-box is-wide">
                <ShieldCheck size={16} />
                <div>
                  <strong>Secret Security</strong>
                  <p>
                    Resend API Key status: <strong>{settings.providerConfigured ? "Set in Worker secrets (never shown in UI)" : "Not configured"}</strong> ·
                    Webhook secret: <strong>{settings.webhookConfigured ? "Configured" : "Not configured"}</strong>.
                  </p>
                </div>
              </div>

              <label className="cms-toggle is-wide">
                <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                <span>Enable outgoing transactional emails (requires RESEND_API_KEY in Worker secrets)</span>
              </label>

              <label className="cms-field"><span>Sender Display Name *</span><input value={fromName} onChange={(e) => setFromName(e.target.value)} required /></label>
              <label className="cms-field"><span>Sender Email Address *</span><input type="email" value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} required /></label>
              <label className="cms-field"><span>Support Reply-To Address *</span><input type="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} required /></label>
              <label className="cms-field">
                <span>Admin Notification Recipients (comma-separated)</span>
                <input value={recipientsText} onChange={(e) => setRecipientsText(e.target.value)} placeholder="admin@imperiial.tech, ops@imperiial.tech" />
              </label>

              <div className="cms-field is-wide">
                <span>Per-Event Notification Toggles</span>
                <div className="cms-permissions-grid">
                  {templates.map((tpl) => {
                    const checked = preferences[tpl.key] ?? true;
                    return (
                      <label key={tpl.key} className="cms-toggle">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setPreferences((prev) => ({ ...prev, [tpl.key]: e.target.checked }))}
                        />
                        <span>{tpl.label} ({tpl.audience})</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="cms-form-actions">
                <button className="admin-primary-button" disabled={saving} type="submit">
                  <Save size={15} /> {saving ? "Saving…" : "Save Email Settings"}
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </div>
    </AdminDashboard>
  );
}
