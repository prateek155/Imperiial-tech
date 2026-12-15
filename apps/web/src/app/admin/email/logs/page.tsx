"use client";

import { useEffect, useState } from "react";
import { RefreshCw, RotateCw, ScrollText } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type LogEntry = {
  id: string;
  templateKey: string;
  eventName: string;
  recipientMasked: string;
  subject: string;
  deliveryStatus: string;
  providerMessageId: string | null;
  errorSummary: string | null;
  retryCount: number;
  createdAt: string;
};

export default function AdminEmailLogsPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function reload(status = statusFilter) {
    setLoading(true);
    setError("");
    const params = status !== "ALL" ? `?status=${encodeURIComponent(status)}` : "";
    void adminRequest<LogEntry[]>(`/email/logs${params}`)
      .then(setLogs)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Logs unavailable."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    let active = true;
    const params = statusFilter !== "ALL" ? `?status=${encodeURIComponent(statusFilter)}` : "";
    adminRequest<LogEntry[]>(`/email/logs${params}`)
      .then((res) => { if (active) setLogs(res); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Logs unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [statusFilter]);

  async function retry(log: LogEntry) {
    const targetEmail = window.prompt(`Enter full verified recipient email to retry "${log.subject}" (raw addresses are not stored in logs):`);
    if (!targetEmail?.trim()) return;
    setError("");
    setNotice("");
    try {
      await adminRequest(`/email/logs/${log.id}/retry`, {
        method: "POST",
        body: JSON.stringify({ targetEmail: targetEmail.trim() }),
      });
      setNotice("Retry email queued via Resend.");
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Retry failed.");
    }
  }

  return (
    <AdminDashboard pageTitle="Email Delivery Logs" requiredPermission="settings.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">AUDIT &amp; TRACKING</p>
            <h1>Email Delivery Logs</h1>
            <p>Privacy-masked delivery status synced with Resend webhooks.</p>
          </div>
          <div className="cms-toolbar">
            <select aria-label="Filter by delivery status" className="cms-category-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="SENT">Sent</option>
              <option value="DELIVERED">Delivered</option>
              <option value="DELAYED">Delayed</option>
              <option value="FAILED">Failed</option>
              <option value="BOUNCED">Bounced</option>
              <option value="COMPLAINED">Complained</option>
              <option value="SKIPPED">Skipped</option>
            </select>
            <button className="admin-secondary-button" onClick={() => reload()} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>

        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading delivery logs…</div>
          ) : logs.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead>
                  <tr><th>Subject &amp; Event</th><th>Recipient</th><th>Provider ID</th><th>Status</th><th>Timestamp</th><th><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <strong>{log.subject || log.templateKey}</strong>
                        <small>{log.eventName}{log.errorSummary ? ` · ${log.errorSummary}` : ""}</small>
                      </td>
                      <td>{log.recipientMasked}</td>
                      <td><code>{log.providerMessageId ?? "—"}</code></td>
                      <td>
                        <span className={`cms-status-pill ${log.deliveryStatus === "DELIVERED" || log.deliveryStatus === "SENT" ? "is-published" : "is-draft"}`}>
                          {log.deliveryStatus}
                        </span>
                      </td>
                      <td><small>{new Date(log.createdAt).toLocaleString()}</small></td>
                      <td>
                        {(log.deliveryStatus === "FAILED" || log.deliveryStatus === "SKIPPED") && (
                          <button className="admin-icon-button" title="Retry delivery" onClick={() => void retry(log)} type="button">
                            <RotateCw size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><ScrollText size={20} /><strong>No email logs match</strong><span>Transactional deliveries appear here automatically.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
