"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { Box, Check, Copy, ImagePlus, RefreshCw, Search, Trash2 } from "lucide-react";
import { AdminDashboard } from "../../dashboard/admin-dashboard";
import { cmsRequest, type CmsRow } from "../cms-client";

type MediaAsset = CmsRow & {
  label: string;
  category?: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: string;
  originalFilename: string;
  isUploaded: boolean;
  createdAt: string;
};

function resolveMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".glb")) return "model/gltf-binary";
  if (lower.endsWith(".gltf")) return "model/gltf+json";
  return "";
}

export function MediaManager() {
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [query, setQuery] = useState("");
  const queryRef = useRef("");
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("website");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (type !== "all") params.set("type", type);
      if (query) params.set("q", query);
      setItems(await cmsRequest<MediaAsset[]>(`/media?${params.toString()}`));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Media library could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const loadCurrent = async () => {
      try {
        const params = new URLSearchParams();
        if (type !== "all") params.set("type", type);
        if (queryRef.current) params.set("q", queryRef.current);
        const data = await cmsRequest<MediaAsset[]>(`/media?${params.toString()}`);
        if (active) setItems(data);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Media library could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCurrent();
    return () => { active = false; };
  }, [type]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const mimeType = resolveMimeType(file);
    const isModel = mimeType.startsWith("model/");
    const isImage = mimeType.startsWith("image/");
    if (!isImage && !isModel) {
      setError("Choose a supported image (JPEG/PNG/WebP/AVIF/GIF) or 3D asset (GLB/GLTF).");
      return;
    }
    const maxBytes = isModel ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(isModel ? "3D assets must be 25 MB or smaller." : "Images must be 10 MB or smaller.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const prepared = await cmsRequest<{ asset: MediaAsset; uploadUrl: string }>("/media/upload", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, mimeType, sizeBytes: file.size, category }),
      });
      const response = await fetch(prepared.uploadUrl, { method: "PUT", headers: { "Content-Type": mimeType }, body: file });
      if (!response.ok) throw new Error("R2 rejected the upload. Check the bucket CORS rules and try again.");
      await cmsRequest(`/media/${prepared.asset.id}/complete`, { method: "POST", body: "{}" });
      setNotice("Asset uploaded and verified.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The asset could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  async function rename(asset: MediaAsset) {
    const label = window.prompt("Media display label", asset.label)?.trim();
    if (!label || label === asset.label) return;
    try {
      const updated = await cmsRequest<MediaAsset>(`/media/${asset.id}`, { method: "PATCH", body: JSON.stringify({ label }) });
      setItems((all) => all.map((item) => item.id === updated.id ? updated : item));
      setNotice("Media label updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The media label could not be changed.");
    }
  }

  async function remove(asset: MediaAsset) {
    if (!window.confirm(`Permanently remove “${asset.label}”? Assets in use are protected.`)) return;
    try {
      await cmsRequest(`/media/${asset.id}`, { method: "DELETE" });
      setItems((all) => all.filter((item) => item.id !== asset.id));
      setNotice("Asset deleted.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The asset could not be deleted.");
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Asset URL copied.");
    } catch {
      setError("The browser could not copy this URL.");
    }
  }

  async function copyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setNotice("Asset ID copied. Paste it into the editor.");
    } catch {
      setError("The browser could not copy this ID.");
    }
  }

  return (
    <AdminDashboard pageTitle="Media Library" requiredPermission="media.read">
      <div className="cms-content">
        <div className="admin-page-heading">
          <div>
            <p className="admin-kicker">CENTRALIZED ASSETS</p>
            <h1>Media Library</h1>
            <p>Upload verified raster images and 3D GLB/GLTF building or city assets to Cloudflare R2.</p>
          </div>
          <div className="cms-toolbar">
            <select aria-label="Upload category" className="cms-category-select" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="website">Website banner / media</option>
              <option value="product">Product logo / cover</option>
              <option value="service">Service icon / image</option>
              <option value="startup">Startup logo / cover</option>
              <option value="building_model">Building GLB / GLTF</option>
              <option value="city_asset">City environment asset</option>
            </select>
            <label className={`admin-primary-button cms-upload-button ${uploading ? "is-disabled" : ""}`}>
              <ImagePlus size={16} />{uploading ? "Uploading…" : "Upload asset"}
              <input
                aria-label="Upload media asset"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp,image/avif,.glb,.gltf,model/gltf-binary,model/gltf+json"
                disabled={uploading}
                onChange={(event) => void upload(event)}
              />
            </label>
          </div>
        </div>
        {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
        {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
        <section className="cms-panel">
          <div className="cms-media-tools">
            <label>
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => { queryRef.current = event.target.value; setQuery(event.target.value); }}
                onKeyDown={(event) => { if (event.key === "Enter") void load(); }}
                placeholder="Search media labels or filenames"
              />
            </label>
            <select aria-label="Filter media by type" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="all">All assets</option>
              <option value="image">All images</option>
              <option value="model">3D models (GLB/GLTF)</option>
              <option value="image/jpeg">JPEG</option>
              <option value="image/png">PNG</option>
              <option value="image/webp">WebP</option>
              <option value="image/avif">AVIF</option>
              <option value="image/gif">GIF</option>
            </select>
            <button className="admin-secondary-button" onClick={() => void load()} type="button">
              <RefreshCw size={15} /> Search
            </button>
          </div>
          {loading ? (
            <div className="cms-loading">Loading media…</div>
          ) : items.length ? (
            <div className="cms-media-grid">
              {items.map((asset) => {
                const isModel = asset.mimeType.startsWith("model/");
                return (
                  <article className="cms-media-card" key={asset.id}>
                    <div className="cms-media-preview">
                      {!asset.isUploaded ? (
                        <span>Upload incomplete</span>
                      ) : isModel ? (
                        <div className="cms-model-badge"><Box size={28} /><span>3D Model</span></div>
                      ) : (
                        <Image src={asset.publicUrl} alt={asset.label} fill sizes="(max-width: 720px) 50vw, 25vw" unoptimized />
                      )}
                    </div>
                    <div className="cms-media-info">
                      <strong title={asset.label}>{asset.label}</strong>
                      <small>{asset.category ?? "website"} · {asset.mimeType} · {(Number(asset.sizeBytes) / 1024).toFixed(0)} KB</small>
                      <small>{new Date(asset.createdAt).toLocaleDateString()}</small>
                      <small className="cms-asset-id" title={asset.id}>{asset.id}</small>
                      <div className="cms-row-actions">
                        <button className="admin-icon-button" aria-label="Copy asset URL" onClick={() => void copyUrl(asset.publicUrl)} type="button"><Copy size={15} /></button>
                        <button className="admin-secondary-button" onClick={() => void copyId(asset.id)} type="button">Copy ID</button>
                        <button className="admin-secondary-button" onClick={() => void rename(asset)} type="button">Rename</button>
                        <button className="admin-icon-button is-danger" aria-label="Delete asset" onClick={() => void remove(asset)} type="button"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="cms-empty">
              <Check size={20} />
              <strong>No assets found</strong>
              <span>{query ? "Try another search, or upload an asset." : "Upload your first image or 3D asset to get started."}</span>
            </div>
          )}
        </section>
        <p className="cms-help-note">
          Supported formats: JPEG, PNG, GIF, WebP, AVIF (max 10 MB) and GLB/GLTF 3D assets (max 25 MB). Executables and SVG are rejected.
        </p>
      </div>
    </AdminDashboard>
  );
}
