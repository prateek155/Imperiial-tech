"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2, Layers, MapPin, Palette, RefreshCw, Route } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type CitySummary = {
  districts: Array<{ id: string; name: string; slug: string; isActive: boolean }>;
  roads: Array<{ id: string; displayName: string; roadType: string; isActive: boolean }>;
  plots: Array<{ id: string; plotNumber: string; status: string }>;
  buildings: Array<{ id: string; nameboardText: string; isPublished: boolean }>;
};

export default function CityManagementPage() {
  const [data, setData] = useState<CitySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [districts, roads, plots, buildings] = await Promise.all([
        adminRequest<CitySummary["districts"]>("/city/districts"),
        adminRequest<CitySummary["roads"]>("/city/roads"),
        adminRequest<CitySummary["plots"]>("/city/plots"),
        adminRequest<CitySummary["buildings"]>("/city/buildings"),
      ]);
      setData({ districts, roads, plots, buildings });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "City state could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      adminRequest<CitySummary["districts"]>("/city/districts"),
      adminRequest<CitySummary["roads"]>("/city/roads"),
      adminRequest<CitySummary["plots"]>("/city/plots"),
      adminRequest<CitySummary["buildings"]>("/city/buildings"),
    ])
      .then(([districts, roads, plots, buildings]) => { if (active) setData({ districts, roads, plots, buildings }); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "City state could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <AdminDashboard pageTitle="City Management" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">VIRTUAL METROPOLIS</p>
            <h1>City Management</h1>
            <p>Coordinate districts, named roads, development plots, buildings, and live 3D city branding.</p>
          </div>
          <div className="cms-toolbar">
            <Link className="admin-secondary-button" href="/startup-hub/explore" target="_blank" rel="noreferrer">Preview 3D City ↗</Link>
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {loading ? (
          <div className="cms-loading"><span className="admin-gate-spinner" /> Loading city topology…</div>
        ) : data ? (
          <div className="cms-stats-grid">
            <Link className="cms-stat-card" href="/admin/hub/districts">
              <span className="cms-stat-icon"><MapPin size={18} /></span>
              <small>Districts</small>
              <strong>{data.districts.filter((d) => d.isActive).length} active</strong>
              <span>{data.districts.length} total configured</span>
            </Link>
            <Link className="cms-stat-card" href="/admin/hub/roads">
              <span className="cms-stat-icon"><Route size={18} /></span>
              <small>Named Roads</small>
              <strong>{data.roads.filter((r) => r.isActive).length} active</strong>
              <span>{data.roads.length} total roads</span>
            </Link>
            <Link className="cms-stat-card" href="/admin/hub/plots">
              <span className="cms-stat-icon"><Layers size={18} /></span>
              <small>Development Plots</small>
              <strong>{data.plots.filter((p) => p.status === "AVAILABLE").length} available</strong>
              <span>{data.plots.filter((p) => p.status === "OCCUPIED").length} occupied · {data.plots.length} total</span>
            </Link>
            <Link className="cms-stat-card" href="/admin/hub/buildings">
              <span className="cms-stat-icon"><Building2 size={18} /></span>
              <small>Published Buildings</small>
              <strong>{data.buildings.filter((b) => b.isPublished).length}</strong>
              <span>{data.buildings.length} total buildings</span>
            </Link>
          </div>
        ) : null}
        <section className="cms-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">APPEARANCE</p><h2>Environment &amp; branding</h2></div><Link className="admin-secondary-button" href="/admin/hub/appearance"><Palette size={15} /> Configure</Link></div>
          <p className="cms-help-note">Changes published to districts, roads, plots, buildings, and appearance update the public 3D city at <code>/startup-hub/explore</code> without redeploying.</p>
        </section>
      </div>
    </AdminDashboard>
  );
}
