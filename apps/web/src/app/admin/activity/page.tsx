"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { AdminDashboard } from "../dashboard/admin-dashboard";
import { adminRequest } from "../admin-client";

type AuditLogRow = {
  id: string;
  event: string;
  resource: string | null;
  resourceId: string | null;
  outcome: string;
  createdAt: string;
  actor: { email: string; displayName: string | null } | null;
};

export default function ActivityLogsPage() {
  const [items, setItems] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await adminRequest<{ items: AuditLogRow[] }>("/system/audit-logs?page=1&pageSize=30");
      setItems(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Activity logs could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<{ items: AuditLogRow[] }>("/system/audit-logs?page=1&pageSize=30")
      .then((result) => { if (active) setItems(result.items); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Activity logs could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <AdminDashboard pageTitle="Activity Logs" requiredPermission="audit.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">RECENT ACTIONS</p>
            <h1>Activity Logs</h1>
            <p>Recent administrative activity across both the Corporate Website and Startup Hub.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load()} type="button">
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading activity…</div>
          ) : items.length ? (
            <ul className="cms-recent-list">
              {items.map((item) => (
                <li key={item.id}>
                  <span>
                    <strong>{item.event}</strong>
                    <small>{item.actor?.email ?? "System"} · {item.resource ?? "platform"} · {new Date(item.createdAt).toLocaleString()}</small>
                  </span>
                  <span className={`cms-status-pill ${item.outcome === "SUCCESS" ? "is-published" : "is-draft"}`}>{item.outcome}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="cms-empty"><Activity size={20} /><strong>No activity yet</strong><span>Administrative actions will appear here.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
