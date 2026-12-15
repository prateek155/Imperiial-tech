"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Palette, RefreshCw, Send } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type Appearance = {
  skyColor: string;
  fogColor: string;
  accentColor: string;
  ambientIntensity: number;
  landmarkTitle: string;
  welcomeBanner: string;
};

const defaults: Appearance = {
  skyColor: "#08131f",
  fogColor: "#08131f",
  accentColor: "#34a7dc",
  ambientIntensity: 0.72,
  landmarkTitle: "IMPERIIAL STARTUP CITY",
  welcomeBanner: "Live city infrastructure",
};

export default function CityAppearanceAdminPage() {
  const [formState, setFormState] = useState<Appearance>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await adminRequest<{ draft?: Partial<Appearance> }>("/city/appearance");
      setFormState({ ...defaults, ...(result.draft ?? {}) });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Appearance settings could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<{ draft?: Partial<Appearance> }>("/city/appearance")
      .then((result) => { if (active) setFormState({ ...defaults, ...(result.draft ?? {}) }); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Appearance settings could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>, publish: boolean) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest("/city/appearance", { method: "PUT", body: JSON.stringify(formState) });
      if (publish) {
        await adminRequest("/city/appearance/publish", { method: "POST", body: "{}" });
        setNotice("City appearance published to the live 3D city.");
      } else {
        setNotice("Appearance draft saved.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Appearance could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminDashboard pageTitle="City Appearance" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">CITY BRANDING &amp; LIGHTING</p>
            <h1>City Appearance</h1>
            <p>Customize 3D sky/fog colors, accent lighting, and city banner branding.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Reload</button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
        <section className="cms-panel">
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading appearance…</div> : (
            <form className="cms-form-grid" onSubmit={(e) => void save(e, true)}>
              <label className="cms-field"><span>Sky Color</span><input value={formState.skyColor} onChange={(e) => setFormState({ ...formState, skyColor: e.target.value })} /></label>
              <label className="cms-field"><span>Fog Color</span><input value={formState.fogColor} onChange={(e) => setFormState({ ...formState, fogColor: e.target.value })} /></label>
              <label className="cms-field"><span>Accent Lighting Color</span><input value={formState.accentColor} onChange={(e) => setFormState({ ...formState, accentColor: e.target.value })} /></label>
              <label className="cms-field"><span>Ambient Light Intensity</span><input type="number" step="0.05" min="0.2" max="2" value={formState.ambientIntensity} onChange={(e) => setFormState({ ...formState, ambientIntensity: Number(e.target.value) })} /></label>
              <label className="cms-field"><span>Landmark Title</span><input value={formState.landmarkTitle} onChange={(e) => setFormState({ ...formState, landmarkTitle: e.target.value })} /></label>
              <label className="cms-field"><span>Welcome Banner</span><input value={formState.welcomeBanner} onChange={(e) => setFormState({ ...formState, welcomeBanner: e.target.value })} /></label>
              <div className="cms-form-actions">
                <button className="admin-secondary-button" disabled={saving} onClick={(e) => void save(e as unknown as FormEvent<HTMLFormElement>, false)} type="button"><Palette size={15} /> Save draft</button>
                <button className="admin-primary-button" disabled={saving} type="submit"><Send size={15} /> Publish appearance</button>
              </div>
            </form>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
