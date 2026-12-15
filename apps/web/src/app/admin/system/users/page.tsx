"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ADMIN_ROLE_KEYS, type AdminRoleKey } from "@imperiial/types";
import { Plus, RefreshCw, Shield, Users, X } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type AdminUserRow = {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  status: "ACTIVE" | "SUSPENDED";
  isInitialSuperAdmin: boolean;
  lastLoginAt: string | null;
  roles: Array<{ id: string; key: AdminRoleKey; name: string }>;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<AdminRoleKey[]>(["WEBSITE_ADMIN"]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setUsers(await adminRequest<AdminUserRow[]>("/system/users"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Administrators could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<AdminUserRow[]>("/system/users")
      .then((rows) => { if (active) setUsers(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Administrators could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function toggleRole(key: AdminRoleKey) {
    setSelectedRoles((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]);
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRoles.length) { setError("Select at least one role."); return; }
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest("/system/users", {
        method: "POST",
        body: JSON.stringify({
          firebaseUid: String(form.get("firebaseUid") ?? "").trim(),
          email: String(form.get("email") ?? "").trim(),
          displayName: String(form.get("displayName") ?? "").trim() || null,
          roleKeys: selectedRoles,
        }),
      });
      setNotice("Administrator provisioned.");
      setCreating(false);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Provisioning failed.");
    } finally {
      setSaving(false);
    }
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !selectedRoles.length) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/system/users/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          displayName: String(form.get("displayName") ?? "").trim() || null,
          status: String(form.get("status") ?? "ACTIVE"),
          roleKeys: selectedRoles,
        }),
      });
      setNotice("Administrator updated.");
      setEditing(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminDashboard pageTitle="Admin Users" requiredPermission="admin.users.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">ACCESS PROVISIONING</p>
            <h1>Admin Users</h1>
            <p>Provision verified Firebase accounts with role assignments. Public admin registration remains disabled.</p>
          </div>
          <div className="cms-toolbar">
            <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
            <button className="admin-primary-button" onClick={() => { setSelectedRoles(["WEBSITE_ADMIN"]); setCreating(true); }} type="button"><Plus size={15} /> Provision admin</button>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {(creating || editing) && (
          <div className="cms-editor-overlay" role="presentation">
            <section className="cms-editor" role="dialog" aria-modal="true">
              <div className="cms-editor-heading">
                <div><p className="admin-kicker">{editing ? "EDIT ADMIN" : "PROVISION ADMIN"}</p><h2>{editing ? editing.email : "New administrator"}</h2></div>
                <button className="admin-icon-button" aria-label="Close" onClick={() => { setCreating(false); setEditing(null); }} type="button"><X size={18} /></button>
              </div>
              <form className="cms-form-grid" onSubmit={(e) => void (editing ? submitEdit(e) : submitCreate(e))}>
                {!editing && (
                  <>
                    <label className="cms-field"><span>Firebase UID *</span><input name="firebaseUid" required placeholder="Firebase Auth UID" /></label>
                    <label className="cms-field"><span>Verified Email *</span><input name="email" type="email" required placeholder="admin@imperiial.tech" /></label>
                  </>
                )}
                <label className="cms-field"><span>Display Name</span><input name="displayName" defaultValue={editing?.displayName ?? ""} /></label>
                {editing && (
                  <label className="cms-field"><span>Account Status</span>
                    <select name="status" defaultValue={editing.status}>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                    </select>
                  </label>
                )}
                <div className="cms-field is-wide">
                  <span>Assigned Roles *</span>
                  <div className="cms-role-checks">
                    {ADMIN_ROLE_KEYS.map((roleKey) => (
                      <label className="cms-toggle" key={roleKey}>
                        <input type="checkbox" checked={selectedRoles.includes(roleKey)} onChange={() => toggleRole(roleKey)} />
                        <span>{roleKey}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="cms-form-actions">
                  <button className="admin-secondary-button" onClick={() => { setCreating(false); setEditing(null); }} type="button">Cancel</button>
                  <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : editing ? "Save changes" : "Provision administrator"}</button>
                </div>
              </form>
            </section>
          </div>
        )}

        <section className="cms-panel">
          {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading administrators…</div> : users.length ? (
            <div className="cms-table-wrap">
              <table className="cms-table">
                <thead><tr><th>Administrator</th><th>Roles</th><th>Status</th><th>Last Login</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <strong>{user.displayName || user.email} {user.isInitialSuperAdmin && <Shield size={12} />}</strong>
                        <small>{user.email} · {user.firebaseUid}</small>
                      </td>
                      <td>{user.roles.map((r) => r.key).join(", ") || "None"}</td>
                      <td><span className={`cms-status-pill ${user.status === "ACTIVE" ? "is-published" : "is-draft"}`}>{user.status}</span></td>
                      <td>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "—"}</td>
                      <td>
                        <button
                          className="admin-secondary-button"
                          onClick={() => {
                            setEditing(user);
                            setSelectedRoles(user.roles.map((r) => r.key));
                          }}
                          type="button"
                        >Manage</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cms-empty"><Users size={20} /><strong>No admin records</strong><span>Provisioned accounts will appear here.</span></div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
