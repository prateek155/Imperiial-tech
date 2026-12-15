"use client";

import { useEffect, useState } from "react";
import { RefreshCw, ScrollText } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type AuditLog = {
  id: string;
  event: string;
  resource: string | null;
  resourceId: string | null;
  outcome: string;
  metadata: Record<string, string | number | boolean | null> | null;
  createdAt: string;
  actor: { email: string; displayName: string | null } | null;
};

export default function AuditLogsPage() {
  const [items, setItems] = useState<AuditLog[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(targetPage = page) {
    setLoading(true);
    setError("");
    try {
      const result = await adminRequest<{ items: AuditLog[]; total: number; totalPages: number }>(`/system/audit-logs?page=${targetPage}&pageSize=30`);
      setItems(result.items);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.totalPages));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Audit logs could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<{ items: AuditLog[]; total: number; totalPages: number }>(`/system/audit-logs?page=${page}&pageSize=30`)
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setTotal(result.total);
        setTotalPages(Math.max(1, result.totalPages));
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Audit logs could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page]);

  return (
    <AdminDashboard pageTitle="Audit Logs" requiredPermission="audit.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">SECURITY &amp; TRACEABILITY</p>
            <h1>Audit Logs</h1>
            <p>{total} recorded administrative operations across website, city, and system modules.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load(page)} type="button"><RefreshCw size={15} /> Refresh</button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}

        <section className="cms-panel">
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading audit trail…</div> : items.length ? (
            <>
              <div className="cms-table-wrap">
                <table className="cms-table">
                  <thead><tr><th>Event</th><th>Actor</th><th>Resource</th><th>Outcome</th><th>Timestamp</th></tr></thead>
                  <tbody>
                    {items.map((log) => (
                      <tr key={log.id}>
                        <td><strong>{log.event}</strong>{log.metadata && <small>{JSON.stringify(log.metadata)}</small>}</td>
                        <td>{log.actor?.email ?? "System"}</td>
                        <td><span>{log.resource ?? "—"}</span>{log.resourceId && <small className="cms-record-id">{log.resourceId}</small>}</td>
                        <td><span className={`cms-status-pill ${log.outcome === "SUCCESS" ? "is-published" : "is-draft"}`}>{log.outcome}</span></td>
                        <td>{new Date(log.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="startup-pagination">
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">Previous</button>
                  <span>Page {page} of {totalPages}</span>
                  <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} type="button">Next</button>
                </div>
              )}
            </>
          ) : (
            <div className="cms-empty"><ScrollText size={20} /><strong>No audit entries yet</strong><span>Administrative actions are logged here automatically.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
