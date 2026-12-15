"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Boxes, Building2, Layers, MapPin, Plus, RefreshCw, Rocket, Route, ShieldCheck } from "lucide-react";
import { AdminDashboard } from "../dashboard/admin-dashboard";
import { adminRequest } from "../admin-client";

type OverviewMetrics = {
  startupHub: {
    totalStartups: number;
    pendingApplications: number;
    approvedStartups: number;
    availablePlots: number;
    occupiedPlots: number;
    totalDistricts: number;
    totalRoads: number;
    totalBuildings: number;
    totalTemplates: number;
  };
  pendingApprovals: Array<{ id: string; name: string; industry: string; applicationStatus: string; createdAt: string }>;
};

const quickLinks = [
  { href: "/admin/hub/applications", label: "Review startup applications", icon: ShieldCheck },
  { href: "/admin/hub/districts", label: "Manage districts", icon: MapPin },
  { href: "/admin/hub/roads", label: "Manage roads", icon: Route },
  { href: "/admin/hub/plots", label: "Assign & release plots", icon: Layers },
  { href: "/admin/hub/buildings", label: "Building templates & buildings", icon: Boxes },
  { href: "/admin/hub/startups", label: "Manage startups", icon: Rocket },
];

export default function HubOverviewPage() {
  const [data, setData] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await adminRequest<OverviewMetrics>("/city/overview"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Startup Hub overview could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<OverviewMetrics>("/city/overview")
      .then((result) => { if (active) setData(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Startup Hub overview could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <AdminDashboard pageTitle="Hub Overview" requiredPermission="city.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">STARTUP HUB WORKSPACE</p>
            <h1>Startup Hub Overview</h1>
            <p>Control the virtual business city, districts, roads, plots, buildings, and startup approvals.</p>
          </div>
          <div className="cms-toolbar">
            <Link className="admin-secondary-button" href="/startup-hub/explore" target="_blank" rel="noreferrer">Open 3D City ↗</Link>
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {loading ? (
          <div className="cms-loading"><span className="admin-gate-spinner" /> Loading Startup Hub metrics…</div>
        ) : data ? (
          <>
            <section className="cms-stats-grid" aria-label="Startup Hub totals">
              <article className="cms-stat-card"><span className="cms-stat-icon"><Rocket size={18} /></span><small>Startups</small><strong>{data.startupHub.totalStartups}</strong><span>{data.startupHub.approvedStartups} approved · {data.startupHub.pendingApplications} pending</span></article>
              <article className="cms-stat-card"><span className="cms-stat-icon"><MapPin size={18} /></span><small>Districts &amp; Roads</small><strong>{data.startupHub.totalDistricts} / {data.startupHub.totalRoads}</strong><span>Active districts and named roads</span></article>
              <article className="cms-stat-card"><span className="cms-stat-icon"><Layers size={18} /></span><small>City Plots</small><strong>{data.startupHub.occupiedPlots} / {data.startupHub.availablePlots + data.startupHub.occupiedPlots}</strong><span>{data.startupHub.availablePlots} available plots</span></article>
              <article className="cms-stat-card"><span className="cms-stat-icon"><Building2 size={18} /></span><small>Buildings &amp; Templates</small><strong>{data.startupHub.totalBuildings}</strong><span>{data.startupHub.totalTemplates} active building templates</span></article>
            </section>
            <div className="cms-two-column">
              <section className="cms-panel">
                <div className="cms-panel-heading"><div><p className="admin-kicker">CITY CONTROLS</p><h2>Hub modules</h2></div></div>
                <div className="cms-quick-actions">
                  {quickLinks.map(({ href, label, icon: Icon }) => (
                    <Link href={href} key={href}><Icon size={17} />{label}<Plus size={15} /></Link>
                  ))}
                </div>
              </section>
              <section className="cms-panel">
                <div className="cms-panel-heading"><div><p className="admin-kicker">APPLICATIONS</p><h2>Pending review</h2></div></div>
                {data.pendingApprovals.length ? (
                  <ul className="cms-recent-list">
                    {data.pendingApprovals.map((item) => (
                      <li key={item.id}>
                        <span><strong>{item.name}</strong><small>{item.industry}</small></span>
                        <Link className="admin-secondary-button" href="/admin/hub/applications">Review</Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="cms-empty"><ShieldCheck size={20} /><strong>No pending applications</strong><span>Submitted startup applications will appear here.</span></div>
                )}
              </section>
            </div>
          </>
        ) : null}
      </div>
    </AdminDashboard>
  );
}
