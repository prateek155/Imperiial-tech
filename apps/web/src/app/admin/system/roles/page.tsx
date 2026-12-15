"use client";

import { useEffect, useState } from "react";
import { KeyRound, RefreshCw, Save, Shield } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { adminRequest } from "../../admin-client";

type RoleRow = {
  id: string;
  key: string;
  name: string;
  description: string;
  permissions: string[];
};

type PermissionRow = {
  id: string;
  key: string;
  module: string;
  action: string;
  description: string;
};

export default function RolesPermissionsPage() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await adminRequest<{ roles: RoleRow[]; permissions: PermissionRow[] }>("/system/roles");
      setRoles(result.roles);
      setPermissions(result.permissions);
      const first = result.roles[0];
      if (first) {
        setSelectedRoleId((curr) => curr || first.id);
        setDraftPermissions(first.permissions);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Roles could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<{ roles: RoleRow[]; permissions: PermissionRow[] }>("/system/roles")
      .then((result) => {
        if (!active) return;
        setRoles(result.roles);
        setPermissions(result.permissions);
        const first = result.roles[0];
        if (first) {
          setSelectedRoleId((curr) => curr || first.id);
          setDraftPermissions(first.permissions);
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Roles could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const activeRole = roles.find((r) => r.id === selectedRoleId) ?? null;

  function chooseRole(role: RoleRow) {
    setSelectedRoleId(role.id);
    setDraftPermissions(role.permissions);
    setNotice("");
    setError("");
  }

  function togglePermission(key: string) {
    if (activeRole?.key === "SUPER_ADMIN") return;
    setDraftPermissions((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]);
  }

  async function savePermissions() {
    if (!activeRole || activeRole.key === "SUPER_ADMIN") return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(`/system/roles/${activeRole.id}/permissions`, {
        method: "PUT",
        body: JSON.stringify({ permissionKeys: draftPermissions }),
      });
      setNotice(`Updated permissions for ${activeRole.name}.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update role permissions.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminDashboard pageTitle="Roles & Permissions" requiredPermission="admin.roles.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">RBAC POLICY</p>
            <h1>Roles &amp; Permissions</h1>
            <p>Review system role grants and customize non-Super-Admin permission boundaries.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load()} type="button"><RefreshCw size={15} /> Refresh</button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

        {loading ? <div className="cms-loading"><span className="admin-gate-spinner" /> Loading RBAC matrix…</div> : (
          <div className="cms-two-column">
            <section className="cms-panel">
              <div className="cms-panel-heading"><div><p className="admin-kicker">ROLES</p><h2>System roles ({roles.length})</h2></div></div>
              <ul className="cms-recent-list">
                {roles.map((role) => (
                  <li key={role.id}>
                    <span>
                      <strong>{role.name} ({role.key})</strong>
                      <small>{role.description} · {role.permissions.length} permissions</small>
                    </span>
                    <button className="admin-secondary-button" onClick={() => chooseRole(role)} type="button">
                      {selectedRoleId === role.id ? "Selected" : "Inspect"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="cms-panel">
              <div className="cms-panel-heading">
                <div>
                  <p className="admin-kicker">PERMISSION GRANTS</p>
                  <h2>{activeRole ? `${activeRole.name}` : "Select a role"}</h2>
                </div>
                {activeRole && activeRole.key !== "SUPER_ADMIN" && (
                  <button className="admin-primary-button" disabled={saving} onClick={() => void savePermissions()} type="button">
                    <Save size={15} /> {saving ? "Saving…" : "Save grants"}
                  </button>
                )}
              </div>
              {activeRole?.key === "SUPER_ADMIN" && (
                <p className="cms-help-note"><Shield size={13} /> SUPER_ADMIN retains all permissions to ensure recovery and governance.</p>
              )}
              <div className="cms-permissions-grid">
                {permissions.map((perm) => (
                  <label className="cms-toggle" key={perm.id} title={perm.description}>
                    <input
                      type="checkbox"
                      disabled={!activeRole || activeRole.key === "SUPER_ADMIN"}
                      checked={draftPermissions.includes(perm.key)}
                      onChange={() => togglePermission(perm.key)}
                    />
                    <span><KeyRound size={12} /> {perm.key}</span>
                  </label>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </AdminDashboard>
  );
}
