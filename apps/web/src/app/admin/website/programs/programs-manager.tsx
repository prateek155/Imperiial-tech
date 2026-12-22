"use client";

import {
  CheckCircle2,
  Code2,
  ExternalLink,
  Globe2,
  GraduationCap,
  Mail,
  MessageSquare,
  Phone,
  Power,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { adminRequest } from "@/app/admin/admin-client";
import { AdminDashboard } from "@/app/admin/dashboard/admin-dashboard";
import {
  PROGRAM_REVIEW_STATUSES,
  programHref,
  safeExternalUrl,
  type ProgramApplicationRecord,
  type ProgramConfig,
  type ProgramReviewStatus,
  type ProgramSlug,
} from "@/lib/programs";

type TabKey = "applications" | "settings";

type ProgramDraft = {
  enabled: boolean;
  title: string;
  badge: string;
  ctaLabel: string;
  summary: string;
  description: string;
  eligibilityText: string;
  requirementsText: string;
  highlightsText: string;
};

function configToDraft(item: ProgramConfig): ProgramDraft {
  return {
    enabled: item.enabled,
    title: item.title,
    badge: item.badge,
    ctaLabel: item.ctaLabel,
    summary: item.summary,
    description: item.description,
    eligibilityText: item.eligibility.join("\n"),
    requirementsText: item.requirements.join("\n"),
    highlightsText: item.highlights.join("\n"),
  };
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function statusBadgeClass(status: ProgramReviewStatus): string {
  if (status === "ACCEPTED") return "program-status-badge is-accepted";
  if (status === "REJECTED") return "program-status-badge is-rejected";
  if (status === "DISCUSSION") return "program-status-badge is-discussion";
  return "program-status-badge is-pending";
}

function statusLabel(status: ProgramReviewStatus): string {
  if (status === "ACCEPTED") return "Accepted";
  if (status === "REJECTED") return "Rejected";
  if (status === "DISCUSSION") return "Discussion";
  return "Pending Review";
}

export function ProgramsManager() {
  const [tab, setTab] = useState<TabKey>("applications");
  const [configs, setConfigs] = useState<Record<ProgramSlug, ProgramDraft> | null>(null);
  const [applications, setApplications] = useState<ProgramApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSlug, setSavingSlug] = useState<ProgramSlug | null>(null);
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [programFilter, setProgramFilter] = useState<"all" | ProgramSlug>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ProgramReviewStatus>("all");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [sendEmailMap, setSendEmailMap] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [configRows, appRows] = await Promise.all([
          adminRequest<ProgramConfig[]>("/programs/config"),
          adminRequest<ProgramApplicationRecord[]>("/programs/applications"),
        ]);
        if (!active) return;
        const map = {} as Record<ProgramSlug, ProgramDraft>;
        for (const item of configRows) {
          map[item.slug] = configToDraft(item);
        }
        setConfigs(map);
        setApplications(appRows);
        const initialNotes: Record<string, string> = {};
        for (const app of appRows) initialNotes[app.id] = app.adminReplyNote || "";
        setNoteDrafts(initialNotes);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Failed to load programs data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function saveProgramConfig(slug: ProgramSlug, nextDraft: ProgramDraft, successMsg?: string) {
    setSavingSlug(slug);
    setError("");
    setNotice("");
    try {
      const saved = await adminRequest<ProgramConfig>(`/programs/${slug}/config`, {
        method: "PUT",
        body: JSON.stringify({
          enabled: nextDraft.enabled,
          title: nextDraft.title,
          badge: nextDraft.badge,
          ctaLabel: nextDraft.ctaLabel,
          summary: nextDraft.summary,
          description: nextDraft.description,
          eligibility: splitLines(nextDraft.eligibilityText),
          requirements: splitLines(nextDraft.requirementsText),
          highlights: splitLines(nextDraft.highlightsText),
        }),
      });
      setConfigs((prev) => (prev ? { ...prev, [slug]: configToDraft(saved) } : prev));
      setNotice(successMsg ?? `${saved.title} settings updated.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save program settings.");
    } finally {
      setSavingSlug(null);
    }
  }

  async function toggleProgramEnabled(slug: ProgramSlug) {
    if (!configs) return;
    const current = configs[slug];
    const nextDraft: ProgramDraft = { ...current, enabled: !current.enabled };
    await saveProgramConfig(
      slug,
      nextDraft,
      `${current.title} is now ${nextDraft.enabled ? "ON (visible in header & floating buttons)" : "OFF (hidden from public site)"}.`,
    );
  }

  async function updateApplication(
    app: ProgramApplicationRecord,
    patch: { reviewStatus?: ProgramReviewStatus; adminReplyNote?: string },
  ) {
    setBusyAppId(app.id);
    setError("");
    setNotice("");
    try {
      const updated = await adminRequest<ProgramApplicationRecord>(`/programs/applications/${app.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          reviewStatus: patch.reviewStatus,
          adminReplyNote: patch.adminReplyNote ?? noteDrafts[app.id] ?? app.adminReplyNote,
          isRead: true,
          sendEmail: Boolean(sendEmailMap[app.id]),
        }),
      });
      setApplications((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setNoteDrafts((prev) => ({ ...prev, [updated.id]: updated.adminReplyNote }));
      setNotice(
        `Updated ${updated.name} (${updated.referenceId}) -> ${statusLabel(updated.reviewStatus)}${
          sendEmailMap[app.id] ? " (email queued)" : ""
        }.`,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update application.");
    } finally {
      setBusyAppId(null);
    }
  }

  async function deleteApplication(app: ProgramApplicationRecord) {
    if (!window.confirm(`Delete application from ${app.name} (${app.referenceId})? This cannot be undone.`)) return;
    setBusyAppId(app.id);
    setError("");
    try {
      await adminRequest(`/programs/applications/${app.id}`, { method: "DELETE" });
      setApplications((prev) => prev.filter((row) => row.id !== app.id));
      setNotice(`Application ${app.referenceId} deleted.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete application.");
    } finally {
      setBusyAppId(null);
    }
  }

  const filteredApps = applications.filter((app) => {
    if (programFilter !== "all" && app.programSlug !== programFilter) return false;
    if (statusFilter !== "all" && app.reviewStatus !== statusFilter) return false;
    return true;
  });

  const counts = {
    total: applications.length,
    pending: applications.filter((a) => a.reviewStatus === "PENDING").length,
    discussion: applications.filter((a) => a.reviewStatus === "DISCUSSION").length,
    accepted: applications.filter((a) => a.reviewStatus === "ACCEPTED").length,
    rejected: applications.filter((a) => a.reviewStatus === "REJECTED").length,
  };

  return (
    <AdminDashboard pageTitle="Programs & Hiring" requiredPermission="website.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">TALENT &amp; CAMPUS ECOSYSTEM</p>
            <h1>Campus Ambassador &amp; Internship Programs</h1>
            <p>
              Toggle programs ON or OFF anytime, manage description/eligibility/requirements, and review incoming student applications.
            </p>
          </div>
          <div className="program-admin-tabs" role="tablist" aria-label="Programs management view">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "applications"}
              className={tab === "applications" ? "admin-primary-button" : "admin-secondary-button"}
              onClick={() => setTab("applications")}
            >
              Applications ({counts.total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "settings"}
              className={tab === "settings" ? "admin-primary-button" : "admin-secondary-button"}
              onClick={() => setTab("settings")}
            >
              Program ON/OFF &amp; Content
            </button>
          </div>
        </div>

        {error && (
          <p className="cms-alert cms-alert-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="cms-alert cms-alert-success" role="status">
            {notice}
          </p>
        )}

        {loading ? (
          <div className="cms-loading">Loading programs &amp; applications…</div>
        ) : tab === "settings" && configs ? (
          <div className="program-config-grid">
            {(["campus-ambassador", "internship"] as ProgramSlug[]).map((slug) => {
              const draft = configs[slug];
              const isSaving = savingSlug === slug;
              return (
                <section className="cms-panel program-config-card" key={slug}>
                  <div className="program-config-head">
                    <div>
                      <span className={`program-live-pill ${draft.enabled ? "is-on" : "is-off"}`}>
                        {draft.enabled ? "LIVE ON WEBSITE & HEADER" : "CURRENTLY OFF"}
                      </span>
                      <h2>{draft.title}</h2>
                    </div>
                    <div className="program-config-actions">
                      {draft.enabled && (
                        <a
                          className="admin-secondary-button"
                          href={programHref(slug)}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          <span>View Page</span>
                          <ExternalLink size={14} />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={isSaving}
                        className={draft.enabled ? "admin-secondary-button is-toggle-on" : "admin-primary-button"}
                        onClick={() => void toggleProgramEnabled(slug)}
                      >
                        <Power size={15} />
                        <span>{draft.enabled ? "Turn OFF" : "Turn ON"}</span>
                      </button>
                    </div>
                  </div>

                  <div className="program-config-form">
                    <div className="program-config-row">
                      <label className="cms-field">
                        <span>Program Title</span>
                        <input
                          value={draft.title}
                          onChange={(e) =>
                            setConfigs((prev) =>
                              prev ? { ...prev, [slug]: { ...prev[slug], title: e.target.value } } : prev,
                            )
                          }
                        />
                      </label>
                      <label className="cms-field">
                        <span>Header &amp; Floating Button Label</span>
                        <input
                          value={draft.ctaLabel}
                          onChange={(e) =>
                            setConfigs((prev) =>
                              prev ? { ...prev, [slug]: { ...prev[slug], ctaLabel: e.target.value } } : prev,
                            )
                          }
                        />
                      </label>
                    </div>

                    <div className="program-config-row">
                      <label className="cms-field">
                        <span>Hero Kicker / Badge</span>
                        <input
                          value={draft.badge}
                          onChange={(e) =>
                            setConfigs((prev) =>
                              prev ? { ...prev, [slug]: { ...prev[slug], badge: e.target.value } } : prev,
                            )
                          }
                        />
                      </label>
                      <label className="cms-field">
                        <span>Short Hero Summary</span>
                        <input
                          value={draft.summary}
                          onChange={(e) =>
                            setConfigs((prev) =>
                              prev ? { ...prev, [slug]: { ...prev[slug], summary: e.target.value } } : prev,
                            )
                          }
                        />
                      </label>
                    </div>

                    <label className="cms-field">
                      <span>Full Program Description</span>
                      <textarea
                        rows={3}
                        value={draft.description}
                        onChange={(e) =>
                          setConfigs((prev) =>
                            prev ? { ...prev, [slug]: { ...prev[slug], description: e.target.value } } : prev,
                          )
                        }
                      />
                    </label>

                    <label className="cms-field">
                      <span>Eligibility Criteria (one point per line)</span>
                      <textarea
                        rows={4}
                        value={draft.eligibilityText}
                        onChange={(e) =>
                          setConfigs((prev) =>
                            prev ? { ...prev, [slug]: { ...prev[slug], eligibilityText: e.target.value } } : prev,
                          )
                        }
                      />
                    </label>

                    <label className="cms-field">
                      <span>Requirements &amp; Expectations (one point per line)</span>
                      <textarea
                        rows={4}
                        value={draft.requirementsText}
                        onChange={(e) =>
                          setConfigs((prev) =>
                            prev ? { ...prev, [slug]: { ...prev[slug], requirementsText: e.target.value } } : prev,
                          )
                        }
                      />
                    </label>

                    <label className="cms-field">
                      <span>Program Highlights / Perks (one point per line)</span>
                      <textarea
                        rows={3}
                        value={draft.highlightsText}
                        onChange={(e) =>
                          setConfigs((prev) =>
                            prev ? { ...prev, [slug]: { ...prev[slug], highlightsText: e.target.value } } : prev,
                          )
                        }
                      />
                    </label>

                    <div className="program-save-bar">
                      <button
                        type="button"
                        disabled={isSaving}
                        className="admin-primary-button"
                        onClick={() => void saveProgramConfig(slug, draft)}
                      >
                        {isSaving ? "Saving…" : `Save ${draft.ctaLabel} Content`}
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="program-review-shell">
            <div className="program-stats-bar">
              <div className="cms-panel program-stat-box">
                <span>Total Applications</span>
                <strong>{counts.total}</strong>
              </div>
              <div className="cms-panel program-stat-box">
                <span>Pending Review</span>
                <strong>{counts.pending}</strong>
              </div>
              <div className="cms-panel program-stat-box">
                <span>In Discussion</span>
                <strong>{counts.discussion}</strong>
              </div>
              <div className="cms-panel program-stat-box">
                <span>Accepted</span>
                <strong>{counts.accepted}</strong>
              </div>
              <div className="cms-panel program-stat-box">
                <span>Rejected</span>
                <strong>{counts.rejected}</strong>
              </div>
            </div>

            <div className="program-filter-row">
              <select
                aria-label="Filter by program"
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value as "all" | ProgramSlug)}
              >
                <option value="all">All Programs</option>
                <option value="campus-ambassador">Campus Ambassador</option>
                <option value="internship">Internship Program</option>
              </select>

              <select
                aria-label="Filter by review status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | ProgramReviewStatus)}
              >
                <option value="all">All Review Statuses</option>
                {PROGRAM_REVIEW_STATUSES.map((s) => (
                  <option value={s} key={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            {filteredApps.length === 0 ? (
              <div className="cms-panel cms-empty">
                <GraduationCap size={26} />
                <strong>No program applications match this filter</strong>
                <span>
                  Once students apply via /campus-ambassador or /internship, their details appear here for review.
                </span>
              </div>
            ) : (
              <div className="cms-inquiry-list">
                {filteredApps.map((app) => {
                  const safeLinkedin = safeExternalUrl(app.linkedinUrl);
                  const safeGithub = safeExternalUrl(app.githubUrl);
                  const isBusy = busyAppId === app.id;
                  const subjectPrefill = encodeURIComponent(
                    `Regarding your ${app.programTitle} Application (${app.referenceId})`,
                  );

                  return (
                    <article
                      className={`cms-inquiry-card program-app-card ${app.isRead ? "" : "is-unread"}`}
                      key={app.id}
                    >
                      <div className="cms-inquiry-header">
                        <div>
                          <div className="program-card-badges">
                            <span className="cms-status-pill">
                              {app.programSlug === "campus-ambassador" ? "Campus Ambassador" : "Internship"}
                            </span>
                            <span className={statusBadgeClass(app.reviewStatus)}>{statusLabel(app.reviewStatus)}</span>
                            <span className="program-ref-code">{app.referenceId}</span>
                          </div>
                          <h2>{app.name}</h2>
                          <p>
                            {app.universityName} · <strong>{app.course}</strong>
                          </p>
                        </div>
                        <small>{new Date(app.createdAt).toLocaleString()}</small>
                      </div>

                      <div className="program-app-meta-grid">
                        <div>
                          <span>Email</span>
                          <a href={`mailto:${app.email}?subject=${subjectPrefill}`}>{app.email}</a>
                        </div>
                        <div>
                          <span>Phone</span>
                          <a href={`tel:${app.phone}`}>{app.phone}</a>
                        </div>
                        <div>
                          <span>{app.programSlug === "internship" ? "Preferred Track" : "Academic Year"}</span>
                          <strong>{app.trackOrYear}</strong>
                        </div>
                        {app.durationOrClubs && (
                          <div>
                            <span>{app.programSlug === "internship" ? "Availability / Duration" : "Clubs / Leadership"}</span>
                            <strong>{app.durationOrClubs}</strong>
                          </div>
                        )}
                      </div>

                      {(safeLinkedin || safeGithub) && (
                        <div className="program-profile-links">
                          {safeLinkedin && (
                            <a href={safeLinkedin} target="_blank" rel="noreferrer noopener" className="program-ext-link">
                              <Globe2 size={14} />
                              <span>LinkedIn Profile</span>
                              <ExternalLink size={12} />
                            </a>
                          )}
                          {safeGithub && (
                            <a href={safeGithub} target="_blank" rel="noreferrer noopener" className="program-ext-link">
                              <Code2 size={14} />
                              <span>GitHub Profile</span>
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      )}

                      {app.workExperience && (
                        <div className="program-app-section">
                          <span>Previous Work Experience</span>
                          <p>{app.workExperience}</p>
                        </div>
                      )}

                      <div className="program-app-section">
                        <span>{app.programSlug === "internship" ? "Why Imperiial Internship" : "Campus Plan & Motivation"}</span>
                        <p>{app.motivation}</p>
                      </div>

                      <label className="cms-field">
                        <span>Review &amp; Reply Note</span>
                        <textarea
                          rows={2}
                          placeholder="Add interview notes, call summary, or message to include when emailing..."
                          value={noteDrafts[app.id] ?? app.adminReplyNote}
                          onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))}
                        />
                      </label>

                      <div className="program-app-controls">
                        <div className="program-contact-links">
                          <a className="admin-secondary-button" href={`tel:${app.phone}`}>
                            <Phone size={14} />
                            <span>Call</span>
                          </a>
                          <a
                            className="admin-secondary-button"
                            href={`mailto:${app.email}?subject=${subjectPrefill}`}
                          >
                            <Mail size={14} />
                            <span>Mail Reply</span>
                          </a>
                          <label className="program-email-toggle">
                            <input
                              type="checkbox"
                              checked={Boolean(sendEmailMap[app.id])}
                              onChange={(e) =>
                                setSendEmailMap((prev) => ({ ...prev, [app.id]: e.target.checked }))
                              }
                            />
                            <span>Also email status update</span>
                          </label>
                        </div>

                        <div className="program-status-buttons">
                          <button
                            type="button"
                            disabled={isBusy}
                            className="program-btn-accept"
                            onClick={() => void updateApplication(app, { reviewStatus: "ACCEPTED" })}
                          >
                            <CheckCircle2 size={14} />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            className="program-btn-discussion"
                            onClick={() => void updateApplication(app, { reviewStatus: "DISCUSSION" })}
                          >
                            <MessageSquare size={14} />
                            <span>Discussion</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            className="program-btn-reject"
                            onClick={() => void updateApplication(app, { reviewStatus: "REJECTED" })}
                          >
                            <XCircle size={14} />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            className="admin-secondary-button"
                            onClick={() => void updateApplication(app, {})}
                          >
                            Save Note
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label="Delete application"
                            className="admin-icon-button is-danger"
                            onClick={() => void deleteApplication(app)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </AdminDashboard>
  );
}
