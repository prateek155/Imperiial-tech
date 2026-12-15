"use client";

import { useEffect, useState } from "react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { asString, cmsRequest } from "../cms-client";

type Inquiry = { id: string; name: string; email: string; subject: string; message: string; status: "NEW" | "IN_PROGRESS" | "RESOLVED" | "SPAM"; isRead: boolean; internalNotes: string; createdAt: string };

export function InquiriesManager() {
  const [rows, setRows] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState("all");

  useEffect(() => {
    let active = true;
    const loadCurrent = async () => {
      try {
        const result = await cmsRequest<Inquiry[]>(`/inquiries${status === "all" ? "" : `?status=${status}`}`);
        if (active) setRows(result);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Contact inquiries could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCurrent();
    return () => { active = false; };
  }, [status]);

  async function update(row: Inquiry, patch: Partial<Inquiry>) {
    try {
      const updated = await cmsRequest<Inquiry>(`/inquiries/${row.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      setRows((all) => all.map((item) => item.id === updated.id ? updated : item)); setNotice("Inquiry updated.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The inquiry could not be updated."); }
  }

  async function remove(row: Inquiry) {
    if (!window.confirm(`Delete the inquiry from ${row.name}? This cannot be undone.`)) return;
    try { await cmsRequest(`/inquiries/${row.id}`, { method: "DELETE" }); setRows((all) => all.filter((item) => item.id !== row.id)); setNotice("Inquiry deleted."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The inquiry could not be deleted."); }
  }

  return <AdminDashboard pageTitle="Contact Inquiries" requiredPermission="inquiries.read"><div className="cms-content">
    <div className="admin-page-heading"><div><p className="admin-kicker">PRIVATE MESSAGES</p><h1>Contact Inquiries</h1><p>Messages are available to authorized administrators only. No email notifications are configured by this module.</p></div><select aria-label="Filter inquiries by status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="NEW">New</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option><option value="SPAM">Spam</option></select></div>
    {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}{notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
    {loading ? <div className="cms-loading">Loading inquiries…</div> : rows.length ? <div className="cms-inquiry-list">{rows.map((row) => <article className={`cms-inquiry-card ${row.isRead ? "" : "is-unread"}`} key={row.id}>
      <div className="cms-inquiry-header"><div><span className={`cms-status-pill ${row.isRead ? "" : "is-new"}`}>{row.isRead ? "Read" : "Unread"}</span><h2>{row.subject}</h2><p>{row.name} · <a href={`mailto:${row.email}`}>{row.email}</a></p></div><small>{new Date(row.createdAt).toLocaleString()}</small></div>
      <p className="cms-inquiry-message">{row.message}</p>
      <label className="cms-field"><span>Internal notes</span><textarea rows={2} defaultValue={asString(row.internalNotes)} onBlur={(event) => { if (event.currentTarget.value !== row.internalNotes) void update(row, { internalNotes: event.currentTarget.value }); }} /></label>
      <div className="cms-inquiry-actions"><select aria-label={`Status for ${row.subject}`} value={row.status} onChange={(event) => void update(row, { status: event.target.value as Inquiry["status"] })}><option value="NEW">New</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option><option value="SPAM">Spam</option></select><button className="admin-secondary-button" onClick={() => void update(row, { isRead: !row.isRead })} type="button">Mark {row.isRead ? "unread" : "read"}</button><button className="admin-icon-button is-danger" aria-label="Delete inquiry" onClick={() => void remove(row)} type="button">×</button></div>
    </article>)}</div> : <div className="cms-panel cms-empty"><strong>No inquiries yet</strong><span>Messages sent through the public contact form appear here.</span></div>}
  </div></AdminDashboard>;
}
