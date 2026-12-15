"use client";

import { useEffect, useState } from "react";
import { RefreshCw, UserCheck } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type OwnerRow = {
  id: string;
  email: string;
  displayName: string | null;
  companyRole: string;
  status: "ACTIVE" | "SUSPENDED";
  lastLoginAt: string | null;
  createdAt: string;
};

export default function StartupOwnersAdminPage() {
  const [owners, setOwners] = useState<OwnerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setOwners(await adminRequest<OwnerRow[]>("/startups/owners"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Startup owners could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<OwnerRow[]>("/startups/owners")
      .then((rows) => { if (active) setOwners(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Startup owners could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function toggleStatus(owner: OwnerRow) {
    const next = owner.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    try {
      await adminRequest(`/startups/owners/${owner.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      setNotice(`Owner account set to ${next}.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Status update failed.");
    }
  }

  return (
    <AdminDashboard pageTitle="Startup Owners" requiredPermission="startups.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">FOUNDER ACCOUNTS</p>
            <h1>Startup Owners</h1>
            <p>View registered startup owner accounts and manage portal access status.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading owner accounts…</div>
          ) : owners.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Owner</th><th>Role</th><th>Last Login</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {owners.map((owner) => (
                    <tr key={owner.id}>
                      <td><strong>{owner.displayName || owner.email}</strong><small>{owner.email}</small></td>
                      <td>{owner.companyRole}</td>
                      <td>{owner.lastLoginAt ? new Date(owner.lastLoginAt).toLocaleString() : "—"}</td>
                      <td><span className={`cms-status-pill ${owner.status === "ACTIVE" ? "is-published" : "is-draft"}`}>{owner.status}</span></td>
                      <td><button className="admin-secondary-button" onClick={() => void toggleStatus(owner)} type="button">{owner.status === "ACTIVE" ? "Suspend" : "Activate"}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><UserCheck size={20} /><strong>No startup owners registered yet</strong><span>Owners registering via /startup-hub/portal will appear here.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
