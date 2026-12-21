"use client";

import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw, Save } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type SystemSettings = {
  maintenanceMode: boolean;
  allowOwnerRegistrations: boolean;
  supportEmail: string;
  cityDefaultView: "3d" | "map" | "list";
  auditRetentionDays: number;
};

const defaults: SystemSettings = {
  maintenanceMode: false,
  allowOwnerRegistrations: true,
  supportEmail: "support@imperiialco.tech",
  cityDefaultView: "3d",
  auditRetentionDays: 365,
};

export default function SystemSettingsPage() {
  const [settings, setSettings] = useState<SystemSettings>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await adminRequest<Partial<SystemSettings>>("/system/settings");
      setSettings({ ...defaults, ...result });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Settings could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<Partial<SystemSettings>>("/system/settings")
      .then((result) => { if (active) setSettings({ ...defaults, ...result }); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Settings could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest("/system/settings", { method: "PUT", body: JSON.stringify(settings) });
      setNotice("System settings saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminDashboard pageTitle="System Settings" requiredPermission="settings.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">PLATFORM CONFIGURATION</p>
            <h1>System Settings</h1>
            <p>Manage global Control Center preferences, owner registrations, and city defaults.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Reload</button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        <section className="cms-panel">
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading settings…</div> : (
            <form className="cms-form-grid" onSubmit={(e) => void save(e)}>
              <label className="cms-field"><span>Support Email</span><input type="email" value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} /></label>
              <label className="cms-field"><span>Default City View</span>
                <select value={settings.cityDefaultView} onChange={(e) => setSettings({ ...settings, cityDefaultView: e.target.value as "3d" | "map" | "list" })}>
                  <option value="3d">Interactive 3D City</option>
                  <option value="map">2D District Map</option>
                  <option value="list">Startup List</option>
                </select>
              </label>
              <label className="cms-field"><span>Audit Retention (Days)</span><input type="number" min="30" max="3650" value={settings.auditRetentionDays} onChange={(e) => setSettings({ ...settings, auditRetentionDays: Number(e.target.value) })} /></label>
              <div className="cms-field">
                <label className="cms-toggle"><input type="checkbox" checked={settings.allowOwnerRegistrations} onChange={(e) => setSettings({ ...settings, allowOwnerRegistrations: e.target.checked })} /><span>Allow Startup Owner registrations</span></label>
                <label className="cms-toggle"><input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} /><span>Maintenance mode flag</span></label>
              </div>
              <div className="cms-form-actions">
                <button className="admin-primary-button" disabled={saving} type="submit"><Save size={15} /> {saving ? "Saving…" : "Save settings"}</button>
              </div>
            </form>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
