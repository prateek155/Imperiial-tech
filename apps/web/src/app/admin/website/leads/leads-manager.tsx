"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileUp,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { adminRequest } from "@/app/admin/admin-client";
import { AdminDashboard } from "@/app/admin/dashboard/admin-dashboard";

type LeadItem = {
  id: string;
  name: string;
  phone: string;
  email: string;
  category: string;
  createdAt: string;
  updatedAt: string;
};

type LeadsResponse = {
  items: LeadItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  categories: Array<{ category: string; count: number }>;
};

type ParsedLeadRow = {
  name: string;
  phone: string;
  email: string;
  category: string;
};

const PER_PAGE = 50;
const IMPORT_CHUNK_SIZE = 1000;
const PRESET_CATEGORIES = ["Pharmacy", "Small Business", "Personal", "Clinic / Medical", "Retail Store", "Education"];

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvText(rawText: string, fallbackCategory: string): ParsedLeadRow[] {
  const clean = rawText.replace(/^\uFEFF/, "");
  const lines = clean
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCells = parseCsvLine(lines[0] ?? "").map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const hasHeader =
    firstCells.some((h) => ["name", "fullname", "contactname"].includes(h)) ||
    firstCells.some((h) => ["phone", "number", "mobile", "phonenumber", "contact"].includes(h)) ||
    firstCells.some((h) => ["email", "emailaddress", "mail"].includes(h));

  let nameIdx = 0;
  let phoneIdx = 1;
  let emailIdx = 2;
  let catIdx = 3;
  let startLine = 0;

  if (hasHeader) {
    startLine = 1;
    const foundName = firstCells.findIndex((h) => ["name", "fullname", "contactname"].includes(h));
    const foundPhone = firstCells.findIndex((h) => ["phone", "number", "mobile", "phonenumber", "contact", "tel"].includes(h));
    const foundEmail = firstCells.findIndex((h) => ["email", "emailaddress", "mail"].includes(h));
    const foundCat = firstCells.findIndex((h) => ["category", "type", "segment", "group"].includes(h));

    nameIdx = foundName >= 0 ? foundName : 0;
    phoneIdx = foundPhone >= 0 ? foundPhone : -1;
    emailIdx = foundEmail >= 0 ? foundEmail : -1;
    catIdx = foundCat >= 0 ? foundCat : -1;
  }

  const parsed: ParsedLeadRow[] = [];
  for (let i = startLine; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i] ?? "");
    const name = (cells[nameIdx] ?? "").trim();
    const phone = phoneIdx >= 0 ? (cells[phoneIdx] ?? "").trim() : "";
    const email = emailIdx >= 0 ? (cells[emailIdx] ?? "").trim() : "";
    const category = (catIdx >= 0 ? (cells[catIdx] ?? "").trim() : "") || fallbackCategory;
    if (!name && !phone && !email) continue;
    parsed.push({ name, phone, email, category });
  }
  return parsed;
}

export function LeadsManager() {
  const [data, setData] = useState<LeadsResponse>({
    items: [],
    pagination: { page: 1, limit: PER_PAGE, total: 0, totalPages: 1 },
    categories: [],
  });
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formCategory, setFormCategory] = useState("Pharmacy");
  const [savingForm, setSavingForm] = useState(false);

  // Bulk import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importRawCsv, setImportRawCsv] = useState("");
  const [importDefaultCategory, setImportDefaultCategory] = useState("Pharmacy");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearchQuery(searchInput.trim());
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchLeadsPayload = useCallback(async (targetPage: number, targetCategory: string, targetSearch: string) => {
    const params = new URLSearchParams({
      page: String(targetPage),
      limit: String(PER_PAGE),
    });
    if (targetCategory !== "all") params.set("category", targetCategory);
    if (targetSearch) params.set("search", targetSearch);
    return adminRequest<LeadsResponse>(`/leads?${params.toString()}`);
  }, []);

  const loadLeads = useCallback(async (targetPage: number, targetCategory: string, targetSearch: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchLeadsPayload(targetPage, targetCategory, targetSearch);
      setData(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Failed to load leads.");
    } finally {
      setLoading(false);
    }
  }, [fetchLeadsPayload]);

  useEffect(() => {
    let active = true;
    void fetchLeadsPayload(page, category, searchQuery)
      .then((result) => {
        if (active) {
          setData(result);
          setError("");
        }
      })
      .catch((reason) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Failed to load leads.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, category, searchQuery, fetchLeadsPayload]);

  const parsedPreviewRows = useMemo(
    () => parseCsvText(importRawCsv, importDefaultCategory || "General"),
    [importRawCsv, importDefaultCategory],
  );

  function openAddModal() {
    setEditingLead(null);
    setFormName("");
    setFormPhone("");
    setFormEmail("");
    setFormCategory(category !== "all" ? category : "Pharmacy");
    setFormOpen(true);
  }

  function openEditModal(lead: LeadItem) {
    setEditingLead(lead);
    setFormName(lead.name);
    setFormPhone(lead.phone);
    setFormEmail(lead.email);
    setFormCategory(lead.category);
    setFormOpen(true);
  }

  async function handleSaveLead(event: FormEvent) {
    event.preventDefault();
    setSavingForm(true);
    setError("");
    setNotice("");
    try {
      if (editingLead) {
        await adminRequest(`/leads/${editingLead.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: formName,
            phone: formPhone,
            email: formEmail,
            category: formCategory,
          }),
        });
        setNotice(`Updated lead "${formName}".`);
      } else {
        await adminRequest("/leads", {
          method: "POST",
          body: JSON.stringify({
            name: formName,
            phone: formPhone,
            email: formEmail,
            category: formCategory,
          }),
        });
        setNotice(`Saved lead "${formName}" in ${formCategory}.`);
      }
      setFormOpen(false);
      await loadLeads(page, category, searchQuery);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save lead.");
    } finally {
      setSavingForm(false);
    }
  }

  async function handleDeleteLead(lead: LeadItem) {
    if (!window.confirm(`Delete lead "${lead.name}"?`)) return;
    setError("");
    setNotice("");
    try {
      await adminRequest(`/leads/${lead.id}`, { method: "DELETE" });
      setNotice(`Deleted "${lead.name}".`);
      await loadLeads(page, category, searchQuery);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete lead.");
    }
  }

  function handleCsvFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportRawCsv(typeof reader.result === "string" ? reader.result : "");
    };
    reader.readAsText(file);
  }

  async function handleBulkImport() {
    if (parsedPreviewRows.length === 0) {
      setError("No valid CSV rows detected. Please upload a .csv file or paste lead rows.");
      return;
    }

    setImporting(true);
    setError("");
    setNotice("");

    let totalImported = 0;
    let totalSkipped = 0;
    let totalInvalid = 0;
    const sampleErrors: string[] = [];

    try {
      const totalBatches = Math.ceil(parsedPreviewRows.length / IMPORT_CHUNK_SIZE);
      for (let i = 0; i < totalBatches; i += 1) {
        const chunk = parsedPreviewRows.slice(i * IMPORT_CHUNK_SIZE, (i + 1) * IMPORT_CHUNK_SIZE);
        setImportProgress(`Uploading batch ${i + 1} of ${totalBatches} (${chunk.length} rows)…`);
        const res = await adminRequest<{
          imported: number;
          skippedDuplicates: number;
          invalidCount: number;
          errors: string[];
        }>("/leads/import", {
          method: "POST",
          body: JSON.stringify({
            rows: chunk,
            defaultCategory: importDefaultCategory.trim() || "General",
            skipDuplicates,
          }),
        });
        totalImported += res.imported;
        totalSkipped += res.skippedDuplicates;
        totalInvalid += res.invalidCount;
        if (sampleErrors.length < 5 && res.errors.length > 0) {
          sampleErrors.push(...res.errors.slice(0, 5 - sampleErrors.length));
        }
      }

      setNotice(
        `Bulk import complete: ${totalImported} added, ${totalSkipped} duplicates skipped, ${totalInvalid} invalid.${
          sampleErrors.length ? ` (${sampleErrors[0]})` : ""
        }`,
      );
      setImportOpen(false);
      setImportRawCsv("");
      setImportProgress("");
      setPage(1);
      await loadLeads(1, category, searchQuery);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Bulk import interrupted.");
    } finally {
      setImporting(false);
      setImportProgress("");
    }
  }

  async function handleExportCsv() {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
    if (!apiBase) return;
    setExporting(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (category !== "all") params.set("category", category);
      if (searchQuery) params.set("search", searchQuery);

      const response = await fetch(`${apiBase}/admin/leads/export?${params.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Export failed.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `imperiial-leads-${category === "all" ? "all" : category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice("CSV export downloaded.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not export leads.");
    } finally {
      setExporting(false);
    }
  }

  function downloadSampleCsv() {
    const sample = [
      "name,number,email,category",
      "Apex Care Pharmacy,+91 9876543210,contact@apexpharmacy.in,Pharmacy",
      "Sharma Traders,+91 9811122334,sharma.traders@gmail.com,Small Business",
      "Rohan Verma,+91 9822011223,rohan@gmail.com,Personal",
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "imperiial-leads-sample.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const totalAllCount = data.categories.reduce((acc, item) => acc + item.count, 0);
  const { pagination } = data;
  const startRow = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endRow = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <AdminDashboard pageTitle="Leads Directory" requiredPermission="inquiries.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">CRM &amp; CONTACTS DATABASE</p>
            <h1>Leads Directory</h1>
            <p>
              Store categorized leads (Pharmacy, Small Business, Personal &amp; custom) in Neon PostgreSQL — strictly 50 records per page with bulk CSV import &amp; export.
            </p>
          </div>
          <div className="leads-top-actions">
            <button type="button" className="admin-primary-button" onClick={openAddModal}>
              <Plus size={15} />
              <span>Add Lead</span>
            </button>
            <button type="button" className="admin-secondary-button" onClick={() => setImportOpen(true)}>
              <FileUp size={15} />
              <span>Bulk Import CSV</span>
            </button>
            <button
              type="button"
              className="admin-secondary-button"
              disabled={exporting || pagination.total === 0}
              onClick={() => void handleExportCsv()}
            >
              <Download size={15} />
              <span>{exporting ? "Exporting…" : "Export CSV"}</span>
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

        {/* Category Filter Pills & Search */}
        <div className="cms-panel leads-toolbar">
          <div className="leads-category-chips" role="tablist" aria-label="Filter leads by category">
            <button
              type="button"
              className={category === "all" ? "leads-chip is-active" : "leads-chip"}
              onClick={() => {
                setPage(1);
                setCategory("all");
              }}
            >
              All ({totalAllCount})
            </button>
            {data.categories.map((cat) => (
              <button
                type="button"
                key={cat.category}
                className={category === cat.category ? "leads-chip is-active" : "leads-chip"}
                onClick={() => {
                  setPage(1);
                  setCategory(cat.category);
                }}
              >
                {cat.category} ({cat.count})
              </button>
            ))}
          </div>

          <label className="leads-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search name, phone, email, or category…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>
        </div>

        {/* Leads Table with Hidden Scrollbar */}
        <div className="cms-panel leads-table-card">
          <div className="leads-scroll-viewport">
            {loading ? (
              <div className="cms-loading">Loading leads page {page}…</div>
            ) : data.items.length === 0 ? (
              <div className="cms-empty">
                <strong>No leads found</strong>
                <span>Add a lead manually or use Bulk Import CSV to upload thousands of records at once.</span>
              </div>
            ) : (
              <table className="leads-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Number</th>
                    <th>Email</th>
                    <th>Category</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((lead, idx) => (
                    <tr key={lead.id}>
                      <td className="leads-col-idx">{startRow + idx}</td>
                      <td className="leads-col-name">{lead.name}</td>
                      <td>
                        {lead.phone ? (
                          <a className="leads-inline-link" href={`tel:${lead.phone}`}>
                            <Phone size={13} />
                            <span>{lead.phone}</span>
                          </a>
                        ) : (
                          <span className="leads-empty-val">—</span>
                        )}
                      </td>
                      <td>
                        {lead.email ? (
                          <a className="leads-inline-link" href={`mailto:${lead.email}`}>
                            <Mail size={13} />
                            <span>{lead.email}</span>
                          </a>
                        ) : (
                          <span className="leads-empty-val">—</span>
                        )}
                      </td>
                      <td>
                        <span className="cms-status-pill">{lead.category}</span>
                      </td>
                      <td>
                        <div className="leads-row-actions">
                          <button
                            type="button"
                            aria-label={`Edit ${lead.name}`}
                            className="admin-icon-button"
                            onClick={() => openEditModal(lead)}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${lead.name}`}
                            className="admin-icon-button is-danger"
                            onClick={() => void handleDeleteLead(lead)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Server-Side Pagination Footer */}
          <div className="leads-pagination-bar">
            <span className="leads-pagination-summary">
              Showing <strong>{startRow}–{endRow}</strong> of <strong>{pagination.total}</strong> leads · Max {PER_PAGE}/page
            </span>
            <div className="leads-pagination-controls">
              <button
                type="button"
                className="admin-secondary-button"
                disabled={pagination.page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={15} />
                <span>Prev</span>
              </button>
              <span className="leads-page-indicator">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="admin-secondary-button"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Add / Edit Single Lead Modal */}
        {formOpen && (
          <div className="leads-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingLead ? "Edit lead" : "Add lead"}>
            <div className="cms-panel leads-modal">
              <div className="leads-modal-head">
                <h2>{editingLead ? "Edit Lead" : "Add New Lead"}</h2>
                <button type="button" className="admin-icon-button" aria-label="Close" onClick={() => setFormOpen(false)}>
                  <X size={16} />
                </button>
              </div>
              <form className="leads-form" onSubmit={(e) => void handleSaveLead(e)}>
                <label className="cms-field">
                  <span>Name *</span>
                  <input required maxLength={160} value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Contact or business name" />
                </label>
                <label className="cms-field">
                  <span>Number (Phone)</span>
                  <input maxLength={40} value={formPhone} onChange={(e) => setFormPhone(e.target.value)} placeholder="+91 98765 43210" />
                </label>
                <label className="cms-field">
                  <span>Email</span>
                  <input type="email" maxLength={254} value={formEmail} onChange={(e) => setFormEmail(e.target.value)} placeholder="contact@business.com" />
                </label>
                <label className="cms-field">
                  <span>Category *</span>
                  <input
                    required
                    list="leads-category-presets"
                    maxLength={120}
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="Pharmacy, Small Business, Personal…"
                  />
                  <datalist id="leads-category-presets">
                    {PRESET_CATEGORIES.map((preset) => (
                      <option value={preset} key={preset} />
                    ))}
                  </datalist>
                </label>
                <div className="leads-preset-pills">
                  {PRESET_CATEGORIES.map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      className={formCategory === preset ? "leads-chip is-active" : "leads-chip"}
                      onClick={() => setFormCategory(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="leads-modal-foot">
                  <button type="button" className="admin-secondary-button" onClick={() => setFormOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="admin-primary-button" disabled={savingForm}>
                    {savingForm ? "Saving…" : editingLead ? "Update Lead" : "Save Lead"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Bulk Import CSV Modal */}
        {importOpen && (
          <div className="leads-modal-backdrop" role="dialog" aria-modal="true" aria-label="Bulk import leads CSV">
            <div className="cms-panel leads-modal is-wide">
              <div className="leads-modal-head">
                <div>
                  <h2>Bulk Import Leads (CSV)</h2>
                  <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "#94a3b8" }}>
                    Columns supported: <code>name, number (or phone), email, category</code>. Export Excel files as CSV (.csv) to upload thousands at once.
                  </p>
                </div>
                <button type="button" className="admin-icon-button" aria-label="Close" onClick={() => setImportOpen(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="leads-import-body">
                <div className="leads-import-row">
                  <label className="cms-field">
                    <span>Upload CSV File</span>
                    <input type="file" accept=".csv,text/csv" onChange={handleCsvFileChange} />
                  </label>
                  <label className="cms-field">
                    <span>Default Category (if column blank)</span>
                    <input
                      list="leads-category-presets"
                      value={importDefaultCategory}
                      onChange={(e) => setImportDefaultCategory(e.target.value)}
                      placeholder="Pharmacy"
                    />
                  </label>
                </div>

                <label className="cms-field">
                  <span>Or Paste CSV Rows</span>
                  <textarea
                    rows={5}
                    value={importRawCsv}
                    onChange={(e) => setImportRawCsv(e.target.value)}
                    placeholder={"name,number,email,category\nApex Pharmacy,+91 9876543210,apex@pharma.in,Pharmacy"}
                  />
                </label>

                <div className="leads-import-options">
                  <label className="program-email-toggle">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    <span>Skip duplicate phone numbers or emails already in database</span>
                  </label>
                  <button type="button" className="admin-secondary-button" onClick={downloadSampleCsv}>
                    Download Sample CSV
                  </button>
                </div>

                {parsedPreviewRows.length > 0 && (
                  <div className="leads-import-preview">
                    <strong>Detected {parsedPreviewRows.length} rows (showing first 5):</strong>
                    <ul>
                      {parsedPreviewRows.slice(0, 5).map((row, idx) => (
                        <li key={`${row.name}-${idx}`}>
                          <span>{row.name || "(Missing Name)"}</span> · <span>{row.phone || "—"}</span> · <span>{row.email || "—"}</span> · <b>{row.category}</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {importProgress && <p className="cms-alert cms-alert-success">{importProgress}</p>}

                <div className="leads-modal-foot">
                  <button type="button" className="admin-secondary-button" disabled={importing} onClick={() => setImportOpen(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="admin-primary-button"
                    disabled={importing || parsedPreviewRows.length === 0}
                    onClick={() => void handleBulkImport()}
                  >
                    {importing ? "Importing…" : `Import ${parsedPreviewRows.length} Leads`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminDashboard>
  );
}
