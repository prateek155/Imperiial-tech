"use client";

import type { AdminPermissionKey } from "@imperiial/types";
import {
  Activity, Bell, BookOpen, Boxes, BriefcaseBusiness, Building2, ChevronDown,
  ChevronRight, CircleHelp, FileText, Globe2, GraduationCap, Image, KeyRound, Layers, LayoutDashboard,
  LogOut, Mail, MapPin, Menu, Package, Palette, PanelsTopLeft, Phone, Rocket, Route,
  ScrollText, Settings2, Shield, ShieldCheck, Sparkles, UserCheck, Users, X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "@/components/brand-logo";
import { useIsAdminPortalHost } from "@/components/use-is-admin-host";
import { adminRequest } from "../admin-client";

type AdminProfile = {
  id: string;
  email: string;
  displayName: string | null;
  roles: string[];
  permissions: AdminPermissionKey[];
};

type NavItem = {
  label: string;
  icon: LucideIcon;
  permission: AdminPermissionKey;
  href: string;
};

type NavGroup = {
  id: string;
  title: string;
  items: NavItem[];
};

type OverviewMetrics = {
  corporate: {
    publishedPages: number;
    publishedServices: number;
    publishedProducts: number;
    publishedPosts: number;
    totalInquiries: number;
    unreadInquiries: number;
  };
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
  recentActivity: Array<{ id: string; event: string; resource: string | null; outcome: string; createdAt: string }>;
  pendingApprovals: Array<{ id: string; name: string; industry: string; applicationStatus: string; createdAt: string }>;
};

const navigationGroups: NavGroup[] = [
  {
    id: "main",
    title: "Main",
    items: [
      { label: "Overview Dashboard", icon: LayoutDashboard, permission: "dashboard.read", href: "/admin/dashboard" },
      { label: "Notifications", icon: Bell, permission: "dashboard.read", href: "/admin/notifications" },
      { label: "Activity Logs", icon: Activity, permission: "audit.read", href: "/admin/activity" },
    ],
  },
  {
    id: "corporate",
    title: "Corporate Website",
    items: [
      { label: "Website Overview", icon: Globe2, permission: "website.read", href: "/admin/website" },
      { label: "Homepage", icon: PanelsTopLeft, permission: "website.read", href: "/admin/website/homepage" },
      { label: "Pages & About Us", icon: FileText, permission: "pages.read", href: "/admin/website/pages" },
      { label: "Services", icon: BriefcaseBusiness, permission: "services.read", href: "/admin/website/services" },
      { label: "Products", icon: Package, permission: "products.read", href: "/admin/website/products" },
      { label: "Portfolio", icon: Layers, permission: "portfolio.read", href: "/admin/website/portfolio" },
      { label: "Blog & News", icon: BookOpen, permission: "blog.read", href: "/admin/website/blog" },
      { label: "Media Library", icon: Image, permission: "media.read", href: "/admin/website/media" },
      { label: "Navigation & Footer", icon: Globe2, permission: "navigation.manage", href: "/admin/website/navigation" },
      { label: "SEO Management", icon: Settings2, permission: "seo.manage", href: "/admin/website/seo" },
      { label: "Contact Inquiries", icon: Mail, permission: "inquiries.read", href: "/admin/website/inquiries" },
      { label: "Programs & Hiring", icon: GraduationCap, permission: "website.read", href: "/admin/website/programs" },
      { label: "Leads Directory", icon: Phone, permission: "inquiries.read", href: "/admin/website/leads" },
    ],
  },
  {
    id: "hub",
    title: "Startup Hub",
    items: [
      { label: "Hub Overview", icon: Sparkles, permission: "city.read", href: "/admin/hub" },
      { label: "City Management", icon: Building2, permission: "city.read", href: "/admin/hub/city" },
      { label: "Districts", icon: MapPin, permission: "city.read", href: "/admin/hub/districts" },
      { label: "Roads", icon: Route, permission: "city.read", href: "/admin/hub/roads" },
      { label: "Plots", icon: Layers, permission: "city.read", href: "/admin/hub/plots" },
      { label: "Buildings", icon: Boxes, permission: "city.read", href: "/admin/hub/buildings" },
      { label: "Startups", icon: Rocket, permission: "startups.read", href: "/admin/hub/startups" },
      { label: "Applications", icon: ShieldCheck, permission: "verification.read", href: "/admin/hub/applications" },
      { label: "Startup Owners", icon: UserCheck, permission: "startups.read", href: "/admin/hub/owners" },
      { label: "City Appearance", icon: Palette, permission: "city.read", href: "/admin/hub/appearance" },
    ],
  },
  {
    id: "email",
    title: "Email Management",
    items: [
      { label: "Email Overview", icon: Mail, permission: "settings.read", href: "/admin/email" },
      { label: "Email Templates", icon: FileText, permission: "settings.read", href: "/admin/email/templates" },
      { label: "Email Settings", icon: Settings2, permission: "settings.read", href: "/admin/email/settings" },
      { label: "Delivery Logs", icon: ScrollText, permission: "settings.read", href: "/admin/email/logs" },
      { label: "Test Email Tool", icon: Sparkles, permission: "settings.manage", href: "/admin/email/test" },
    ],
  },
  {
    id: "system",
    title: "System",
    items: [
      { label: "Admin Users", icon: Users, permission: "admin.users.read", href: "/admin/system/users" },
      { label: "Roles & Permissions", icon: KeyRound, permission: "admin.roles.read", href: "/admin/system/roles" },
      { label: "Audit Logs", icon: ScrollText, permission: "audit.read", href: "/admin/system/audit-logs" },
      { label: "System Settings", icon: Settings2, permission: "settings.read", href: "/admin/system/settings" },
    ],
  },
];

const roleLabels: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  WEBSITE_ADMIN: "Website Admin",
  STARTUP_MODERATOR: "Startup Moderator",
  CITY_MANAGER: "City Manager",
  CONTENT_MANAGER: "Content Manager",
  ANALYST: "Analyst",
};

function apiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
}

class UnauthorizedSessionError extends Error {}

async function fetchAdminProfile(): Promise<AdminProfile> {
  const base = apiBaseUrl();
  if (!base) throw new Error("The admin API is not configured.");
  const response = await fetch(`${base}/admin/auth/me`, {
    credentials: "include",
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) throw new UnauthorizedSessionError();
  if (!response.ok) throw new Error("The admin API could not verify this session.");
  const result = await response.json() as { data?: AdminProfile };
  if (!result.data?.id) throw new Error("The admin session response was invalid.");
  return result.data;
}

export function AdminDashboard({
  children,
  pageTitle = "Dashboard",
  requiredPermission,
}: {
  children?: ReactNode;
  pageTitle?: string;
  requiredPermission?: AdminPermissionKey;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const isDedicatedAdminHost = useIsAdminPortalHost();

  useEffect(() => {
    let active = true;
    void fetchAdminProfile()
      .then((adminProfile) => {
        if (!active) return;
        setProfile(adminProfile);
        if (!children) {
          void adminRequest<OverviewMetrics>("/city/overview")
            .then((metrics) => { if (active) setOverview(metrics); })
            .catch(() => undefined);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof UnauthorizedSessionError) router.replace("/admin/login");
        else setUnavailable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [children, router]);

  const visibleGroups = useMemo(() => {
    return navigationGroups.map((group) => ({
      ...group,
      items: group.items.filter((item) => profile?.permissions.includes(item.permission)),
    })).filter((group) => group.items.length > 0);
  }, [profile]);

  function toggleGroup(id: string) {
    setCollapsedGroups((current) => ({ ...current, [id]: !current[id] }));
  }

  async function retrySession() {
    setLoading(true);
    setUnavailable(false);
    try {
      setProfile(await fetchAdminProfile());
    } catch (error) {
      if (error instanceof UnauthorizedSessionError) router.replace("/admin/login");
      else setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    const base = apiBaseUrl();
    if (!base) return;
    setLogoutError("");
    setLoggingOut(true);
    try {
      const response = await fetch(`${base}/admin/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Request": "1",
        },
        body: "{}",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Sign out could not be completed.");
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setLogoutError("Could not sign out right now. Check your connection and try again.");
      setLoggingOut(false);
    }
  }

  if (loading) {
    return (
      <section className="admin-gate" aria-live="polite">
        <span className="admin-gate-spinner" aria-hidden="true" />
        <p>Verifying your admin session…</p>
      </section>
    );
  }

  if (unavailable) {
    return (
      <section className="admin-gate">
        <div className="admin-gate-error"><CircleHelp aria-hidden="true" size={22} /></div>
        <h1>Control Center unavailable</h1>
        <p>The admin API could not verify your session. Check your connection and try again.</p>
        <button className="admin-secondary-button" onClick={() => void retrySession()} type="button">Try again</button>
        <Link className="admin-gate-back" href="/admin/login">Return to sign in</Link>
      </section>
    );
  }

  if (!profile) return null;

  const displayName = profile.displayName?.trim() || profile.email.split("@")[0] || "Administrator";
  const initials = displayName.slice(0, 1).toUpperCase();

  return (
    <div className="admin-shell">
      {mobileOpen && <button className="admin-sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} type="button" />}
      <aside className={mobileOpen ? "admin-sidebar is-open" : "admin-sidebar"}>
        <div className="admin-sidebar-brand-row">
          <Link className="admin-brand admin-sidebar-brand" href="/admin/dashboard" aria-label="Imperiial Control Center">
            <BrandMark className="admin-brand-mark" size={20} />
            <span>imperiial<span>.tech</span></span>
          </Link>
          <button className="admin-mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)} type="button"><X size={19} /></button>
        </div>

        <nav aria-label="Unified Control Center navigation" className="admin-nav">
          {visibleGroups.map((group) => {
            const collapsed = Boolean(collapsedGroups[group.id]);
            return (
              <div className="admin-nav-group" key={group.id}>
                <button
                  aria-expanded={!collapsed}
                  className="admin-nav-group-toggle"
                  onClick={() => toggleGroup(group.id)}
                  type="button"
                >
                  <span>{group.title.toUpperCase()}</span>
                  {collapsed ? <ChevronRight aria-hidden="true" size={13} /> : <ChevronDown aria-hidden="true" size={13} />}
                </button>
                {!collapsed && group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === pathname || (item.href !== "/admin/website" && item.href !== "/admin/hub" && pathname.startsWith(`${item.href}/`));
                  return (
                    <Link
                      aria-current={active ? "page" : undefined}
                      className={active ? "admin-nav-item is-active" : "admin-nav-item"}
                      href={item.href}
                      key={item.href}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon aria-hidden="true" size={16} />
                      <span>{item.label}</span>
                      {active && <ChevronRight aria-hidden="true" className="admin-nav-current" size={14} />}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-sidebar-note">
            <span className="admin-sidebar-note-icon"><Boxes aria-hidden="true" size={16} /></span>
            <span><strong>Unified Control</strong><small>Corporate + Startup Hub</small></span>
          </div>
          <button className="admin-logout-button" disabled={loggingOut} onClick={() => void logout()} type="button">
            <LogOut aria-hidden="true" size={16} /> {loggingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="admin-main-column">
        <header className="admin-topbar">
          <button className="admin-mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)} type="button"><Menu aria-hidden="true" size={20} /></button>
          <div className="admin-breadcrumbs" aria-label="Breadcrumb">
            <span>Control Center</span><ChevronRight aria-hidden="true" size={14} /><strong>{pageTitle}</strong>
          </div>
          <div className="admin-topbar-actions">
            {(() => {
              const publicBase =
                process.env.NEXT_PUBLIC_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
                (isDedicatedAdminHost ? "https://imperiialco.tech" : "");
              return (
                <>
                  <Link className="admin-topbar-pill" href={publicBase ? `${publicBase}/` : "/"} target="_blank" rel="noreferrer">Corporate site ↗</Link>
                  <Link className="admin-topbar-pill" href={publicBase ? `${publicBase}/startup-hub/explore` : "/startup-hub/explore"} target="_blank" rel="noreferrer">3D City ↗</Link>
                </>
              );
            })()}
            <span className="admin-secure-indicator"><span aria-hidden="true" /> Secure session</span>
            <div className="admin-profile-button" aria-label={`Signed in as ${displayName}`}>
              <span className="admin-avatar">{initials}</span>
              <span className="admin-profile-copy"><strong>{displayName}</strong><small>{roleLabels[profile.roles[0] ?? ""] ?? "Administrator"}</small></span>
            </div>
          </div>
        </header>

        <main className="admin-dashboard-content">
          {!children && <>
          <div className="admin-page-heading">
            <div>
              <p className="admin-kicker">UNIFIED CONTROL CENTER</p>
              <h1>Overview Dashboard</h1>
              <p>Welcome back, {displayName}. Manage Imperiial.tech corporate content and the Startup Hub city from one place.</p>
            </div>
            <div className="admin-date-chip"><Activity aria-hidden="true" size={15} /> Live database metrics</div>
          </div>

          {logoutError && <p className="admin-inline-error" role="alert">{logoutError}</p>}

          <section className="admin-overview-grid" aria-label="Account and platform overview">
            <article className="admin-overview-card">
              <div className="admin-card-icon"><Globe2 aria-hidden="true" size={18} /></div>
              <p>CORPORATE WEBSITE</p>
              <strong>{overview ? `${overview.corporate.publishedServices} services · ${overview.corporate.publishedProducts} products` : "Ready"}</strong>
              <span>{overview ? `${overview.corporate.publishedPages} published pages · ${overview.corporate.unreadInquiries} unread inquiries` : "Open Website Management"}</span>
            </article>
            <article className="admin-overview-card">
              <div className="admin-card-icon"><Building2 aria-hidden="true" size={18} /></div>
              <p>STARTUP HUB CITY</p>
              <strong>{overview ? `${overview.startupHub.totalDistricts} districts · ${overview.startupHub.occupiedPlots}/${overview.startupHub.availablePlots + overview.startupHub.occupiedPlots} plots` : "Ready"}</strong>
              <span>{overview ? `${overview.startupHub.totalStartups} startups · ${overview.startupHub.pendingApplications} pending review` : "Open Hub Management"}</span>
            </article>
            <article className="admin-overview-card">
              <div className="admin-card-icon"><Shield aria-hidden="true" size={18} /></div>
              <p>ACCESS &amp; ROLES</p>
              <strong>{profile.roles.map((role) => roleLabels[role] ?? role).join(", ")}</strong>
              <span>{profile.permissions.length} server-verified permissions</span>
            </article>
          </section>

          {overview && (
            <div className="cms-two-column admin-overview-widgets">
              <section className="cms-panel">
                <div className="cms-panel-heading">
                  <div><p className="admin-kicker">APPROVAL QUEUE</p><h2>Pending startup applications</h2></div>
                  <Link className="admin-secondary-button" href="/admin/hub/applications">Review all</Link>
                </div>
                {overview.pendingApprovals.length ? (
                  <ul className="cms-recent-list">
                    {overview.pendingApprovals.map((item) => (
                      <li key={item.id}>
                        <span><strong>{item.name}</strong><small>{item.industry} · {new Date(item.createdAt).toLocaleDateString()}</small></span>
                        <span className="cms-status-pill is-draft">{item.applicationStatus}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="cms-empty"><ShieldCheck size={20} /><strong>Queue clear</strong><span>No startup applications are waiting for review.</span></div>
                )}
              </section>

              <section className="cms-panel">
                <div className="cms-panel-heading">
                  <div><p className="admin-kicker">RECENT AUDIT</p><h2>Recent platform activity</h2></div>
                  <Link className="admin-secondary-button" href="/admin/system/audit-logs">View logs</Link>
                </div>
                {overview.recentActivity.length ? (
                  <ul className="cms-recent-list">
                    {overview.recentActivity.map((item) => (
                      <li key={item.id}>
                        <span><strong>{item.event}</strong><small>{new Date(item.createdAt).toLocaleString()}</small></span>
                        <span className={`cms-status-pill ${item.outcome === "SUCCESS" ? "is-published" : ""}`}>{item.outcome}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="cms-empty"><Activity size={20} /><strong>No recent events</strong><span>Administrative changes are recorded here.</span></div>
                )}
              </section>
            </div>
          )}

          <section className="admin-workspace-panel">
            <div className="admin-workspace-heading">
              <div>
                <p className="admin-kicker">PLATFORM WORKSPACES</p>
                <h2>One Control Center for both experiences.</h2>
                <p>Switch seamlessly between Corporate Website CMS, Startup Hub City infrastructure, startup approvals, and system governance.</p>
              </div>
              <div className="admin-workspace-emblem" aria-hidden="true"><BrandMark size={34} /></div>
            </div>
            <div className="admin-module-preview">
              <Link href="/admin/website"><Globe2 aria-hidden="true" size={17} /> Corporate Website CMS</Link>
              <Link href="/admin/hub"><Building2 aria-hidden="true" size={17} /> Startup Hub &amp; 3D City</Link>
              <Link href="/admin/system/users"><Shield aria-hidden="true" size={17} /> Users, Roles &amp; Audit</Link>
            </div>
          </section>

          <div className="admin-dashboard-bottom">
            <span><ShieldCheck aria-hidden="true" size={14} /> Every mutation is server-authorized and audit-logged</span>
            <span>Session expires after 8 hours</span>
          </div>
          </>}
          {children && (requiredPermission && !profile.permissions.includes(requiredPermission)
            ? <section className="admin-gate"><h1>Access not available</h1><p>Your current role does not have permission to view this module.</p></section>
            : children)}
        </main>
      </div>
    </div>
  );
}
