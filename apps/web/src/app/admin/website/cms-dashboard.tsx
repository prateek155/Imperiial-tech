"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, BookOpen, BriefcaseBusiness, FileText, Image as ImageIcon, Package, Plus, RefreshCw } from "lucide-react";
import { cmsRequest } from "./cms-client";

type DashboardData = {
  pages: number;
  publishedPages: number;
  draftPages: number;
  services: number;
  products: number;
  blogPosts: number;
  recentUpdates: Array<{ id: string; title: string; kind: string; updatedAt: string }>;
};

const quickActions = [
  { href: "/admin/website/pages", label: "Create a page", icon: FileText },
  { href: "/admin/website/services", label: "Add a service", icon: BriefcaseBusiness },
  { href: "/admin/website/products", label: "Add a product", icon: Package },
  { href: "/admin/website/blog", label: "Write an article", icon: BookOpen },
];

export function CmsDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setError("");
    setLoading(true);
    try { setData(await cmsRequest<DashboardData>("/dashboard")); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The CMS dashboard could not be loaded."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    cmsRequest<DashboardData>("/dashboard").then((result) => {
      if (active) setData(result);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "The CMS dashboard could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  if (loading) return <section className="cms-loading" aria-live="polite"><span className="admin-gate-spinner" />Loading website content…</section>;
  if (error) return <section className="cms-panel"><h2>Website management is unavailable</h2><p role="alert">{error}</p><button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Try again</button></section>;
  if (!data) return null;

  const stats = [
    { label: "Website pages", value: data.pages, note: `${data.publishedPages} published · ${data.draftPages} drafts`, icon: FileText },
    { label: "Services", value: data.services, note: "All saved services", icon: BriefcaseBusiness },
    { label: "Products", value: data.products, note: "Including MIGME", icon: Package },
    { label: "Blog posts", value: data.blogPosts, note: "Draft and published", icon: BookOpen },
  ];

  return (
    <div className="cms-content">
      <div className="admin-page-heading">
        <div><p className="admin-kicker">WEBSITE WORKSPACE</p><h1>Website Management</h1><p>Manage published website content from one place.</p></div>
        <span className="admin-date-chip"><Activity size={15} /> Content updates live</span>
      </div>
      <section className="cms-stats-grid" aria-label="Website content totals">
        {stats.map(({ label, value, note, icon: Icon }) => <article className="cms-stat-card" key={label}>
          <span className="cms-stat-icon"><Icon size={18} /></span><small>{label}</small><strong>{value}</strong><span>{note}</span>
        </article>)}
      </section>
      <div className="cms-two-column">
        <section className="cms-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">GET STARTED</p><h2>Quick actions</h2></div></div>
          <div className="cms-quick-actions">{quickActions.map(({ href, label, icon: Icon }) => <Link href={href} key={label}><Icon size={17} />{label}<Plus size={15} /></Link>)}</div>
          <div className="cms-action-links"><Link href="/admin/website/homepage">Edit homepage</Link><Link href="/admin/website/navigation">Manage navigation</Link><Link href="/admin/website/seo">SEO settings</Link><Link href="/admin/website/media"><ImageIcon size={14} /> Media library</Link></div>
        </section>
        <section className="cms-panel">
          <div className="cms-panel-heading"><div><p className="admin-kicker">RECENT ACTIVITY</p><h2>Content updates</h2></div></div>
          {data.recentUpdates.length ? <ul className="cms-recent-list">{data.recentUpdates.map((item) => <li key={`${item.kind}-${item.id}`}><span><strong>{item.title}</strong><small>{new Date(item.updatedAt).toLocaleString()}</small></span><span className="cms-status-pill">Updated</span></li>)}</ul> : <div className="cms-empty"><FileText size={20} /><strong>No content yet</strong><span>Create a page or service to get started.</span></div>}
        </section>
      </div>
    </div>
  );
}
