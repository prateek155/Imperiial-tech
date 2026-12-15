"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Mail, RefreshCw, ScrollText, Settings2, Sparkles, XCircle } from "lucide-react";
import { AdminDashboard } from "../dashboard/admin-dashboard";
import { adminRequest } from "../admin-client";

type OverviewData = {
  settings: {
    enabled: boolean;
    fromName: string;
    fromAddress: string;
    replyTo: string;
    adminRecipients: string[];
    providerConfigured: boolean;
    webhookConfigured: boolean;
  };
  counts: {
    total: number;
    sent: number;
    delivered: number;
    delayed: number;
    bounced: number;
    complained: number;
    failed: number;
    skipped: number;
  };
  recentLogs: Array<{
    id: string;
    templateKey: string;
    recipientMasked: string;
    subject: string;
    deliveryStatus: string;
    providerMessageId: string | null;
    createdAt: string;
  }>;
};

export default function AdminEmailOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function reload() {
    setLoading(true);
    setError("");
    void adminRequest<OverviewData>("/email/overview")
      .then(setData)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Email overview unavailable."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    let active = true;
    adminRequest<OverviewData>("/email/overview")
      .then((res) => { if (active) setData(res); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Email overview unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <AdminDashboard pageTitle="Email Overview" requiredPermission="settings.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">COMMUNICATIONS &amp; DELIVERY</p>
            <h1>Email Management Overview</h1>
            <p>Transactional delivery health via Resend REST API, notification routing, and delivery logs.</p>
          </div>
          <div className="cms-toolbar">
            <Link className="admin-secondary-button" href="/admin/email/settings"><Settings2 size={15} /> Settings</Link>
            <Link className="admin-primary-button" href="/admin/email/test"><Sparkles size={15} /> Test Email</Link>
            <button className="admin-secondary-button" onClick={reload} type="button"><RefreshCw size={15} /> Refresh</button>
          </div>
        </div>

        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}

        {loading ? (
          <div className="cms-loading"><span className="admin-gate-spinner" /> Loading email metrics…</div>
        ) : data ? (
          <>
            {(!data.settings.providerConfigured || !data.settings.enabled) && (
              <p className="cms-alert cms-alert-error" role="status">
                {!data.settings.providerConfigured
                  ? "Resend provider is not configured (RESEND_API_KEY missing in API Worker). Outgoing sends are skipped honestly without faking delivery."
                  : "Email delivery is currently paused (EMAIL_ENABLED=false or disabled in Email Settings)."}
              </p>
            )}

            <div className="cms-stats-grid">
              <div className="cms-stat-card">
                <span className="cms-stat-icon"><Mail size={17} /></span>
                <strong>{data.counts.sent + data.counts.delivered}</strong>
                <span>Sent / Delivered ({data.counts.delivered} confirmed)</span>
              </div>
              <div className="cms-stat-card">
                <span className="cms-stat-icon"><CheckCircle2 size={17} /></span>
                <strong>{data.counts.delivered}</strong>
                <span>Delivered Webhooks</span>
              </div>
              <div className="cms-stat-card">
                <span className="cms-stat-icon"><XCircle size={17} /></span>
                <strong>{data.counts.failed}</strong>
                <span>Failed Deliveries</span>
              </div>
              <div className="cms-stat-card">
                <span className="cms-stat-icon"><AlertTriangle size={17} /></span>
                <strong>{data.counts.bounced + data.counts.complained}</strong>
                <span>Bounced ({data.counts.bounced}) / Complained ({data.counts.complained})</span>
              </div>
            </div>

            <div className="cms-two-column">
              <section className="cms-panel">
                <div className="cms-panel-heading">
                  <div>
                    <p className="admin-kicker">PROVIDER &amp; ROUTING</p>
                    <h2>Sender Configuration</h2>
                  </div>
                </div>
                <ul className="cms-recent-list">
                  <li><span><strong>Sender</strong><small>{data.settings.fromName} &lt;{data.settings.fromAddress}&gt;</small></span><span className={`cms-status-pill ${data.settings.enabled ? "is-published" : "is-draft"}`}>{data.settings.enabled ? "Active" : "Paused"}</span></li>
                  <li><span><strong>Reply-To Support</strong><small>{data.settings.replyTo}</small></span></li>
                  <li><span><strong>Resend API Key</strong><small>{data.settings.providerConfigured ? "Configured in Worker secrets (hidden)" : "Not configured"}</small></span></li>
                  <li><span><strong>Webhook Verification</strong><small>{data.settings.webhookConfigured ? "RESEND_WEBHOOK_SECRET configured" : "Webhook secret pending"}</small></span></li>
                  <li><span><strong>Admin Recipients</strong><small>{data.settings.adminRecipients.length ? data.settings.adminRecipients.join(", ") : "None configured"}</small></span></li>
                </ul>
              </section>

              <section className="cms-panel">
                <div className="cms-panel-heading">
                  <div>
                    <p className="admin-kicker">RECENT ACTIVITY</p>
                    <h2>Latest Email Logs</h2>
                  </div>
                  <Link className="admin-secondary-button" href="/admin/email/logs"><ScrollText size={14} /> All Logs</Link>
                </div>
                {data.recentLogs.length ? (
                  <ul className="cms-recent-list">
                    {data.recentLogs.map((log) => (
                      <li key={log.id}>
                        <span>
                          <strong>{log.subject || log.templateKey}</strong>
                          <small>{log.recipientMasked} · {log.templateKey} · {new Date(log.createdAt).toLocaleString()}</small>
                        </span>
                        <span className={`cms-status-pill ${log.deliveryStatus === "DELIVERED" || log.deliveryStatus === "SENT" ? "is-published" : "is-draft"}`}>
                          {log.deliveryStatus}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="cms-empty"><Mail size={20} /><strong>No email logs recorded yet</strong><span>Send a test email or trigger a lifecycle event to inspect real logs.</span></div>
                )}
              </section>
            </div>
          </>
        ) : null}
      </div>
    </AdminDashboard>
  );
}
