"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, CheckCircle2, RefreshCw } from "lucide-react";
import { AdminDashboard } from "../dashboard/admin-dashboard";
import { adminRequest } from "../admin-client";

type NotificationItem = {
  id: string;
  kind: "startup_application" | "contact_inquiry";
  title: string;
  detail: string;
  href: string;
  createdAt: string;
};

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await adminRequest<NotificationItem[]>("/system/notifications"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Notifications could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    adminRequest<NotificationItem[]>("/system/notifications")
      .then((data) => { if (active) setItems(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Notifications could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <AdminDashboard pageTitle="Notifications" requiredPermission="dashboard.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">CONTROL CENTER ALERTS</p>
            <h1>Notifications</h1>
            <p>Live queue of pending startup applications and unread contact inquiries.</p>
          </div>
          <button className="admin-secondary-button" onClick={() => void load()} type="button">
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        <section className="cms-panel">
          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Loading notifications…</div>
          ) : items.length ? (
            <ul className="cms-recent-list">
              {items.map((item) => (
                <li key={item.id}>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.detail} · {new Date(item.createdAt).toLocaleString()}</small>
                  </span>
                  <Link className="admin-secondary-button" href={item.href}>Open</Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="cms-empty">
              <CheckCircle2 size={20} />
              <strong>All caught up</strong>
              <span><Bell size={13} /> No pending reviews or unread inquiries right now.</span>
            </div>
          )}
        </section>
      </div>
    </AdminDashboard>
  );
}
