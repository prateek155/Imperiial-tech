"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Box, Building2, Compass, List, Map as MapIcon, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import {
  STARTUP_INDUSTRIES,
  type PublicCitySnapshot,
  type PublicStartup,
  type StartupDirectoryData,
  type StartupDirectoryQuery,
  type StartupVerificationFilter,
} from "@imperiial/types";
import { StartupCard } from "@/components/startup-card";
import { StartupCityMap } from "@/components/startup-city-map";
import type { StartupCityBuilding } from "@/data/startup-city";
import { createStartupCitySceneData } from "@/data/startup-city";
import { startupDirectoryUrl } from "@/lib/public-startups";

const StartupCity3D = dynamic(
  () => import("@/components/startup-city-3d").then((module) => module.StartupCity3D),
  {
    ssr: false,
    loading: () => <div className="startup-city-loading-panel" role="status"><span /> Preparing the interactive city…</div>,
  },
);

type Props = {
  initialData: StartupDirectoryData;
  initialCity?: PublicCitySnapshot;
  initialDistrict?: string;
  initialView?: DirectoryView;
  heading?: boolean;
};

type DirectoryView = "3d" | "map" | "list";

export function StartupDirectoryBrowser({ initialData, initialCity, initialDistrict, initialView = "3d", heading = true }: Props) {
  const [directory, setDirectory] = useState(initialData);
  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("all");
  const [district, setDistrict] = useState(initialDistrict ?? "all");
  const [focusedDistrict, setFocusedDistrict] = useState<string | null>(initialDistrict ?? null);
  const [verification, setVerification] = useState<StartupVerificationFilter>("all");
  const [sort, setSort] = useState<"name" | "latest">("latest");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<DirectoryView>(initialView);
  const [selectedStartup, setSelectedStartup] = useState<PublicStartup | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const query: StartupDirectoryQuery = {
        ...(search.trim() ? { q: search.trim() } : {}),
        ...(industry === "all" ? {} : { industry: industry as (typeof STARTUP_INDUSTRIES)[number] }),
        ...(district === "all" ? {} : { district }),
        verification,
        sort,
        page,
        pageSize: 12,
      };
      const url = startupDirectoryUrl(query);
      if (!url) {
        setDirectory(initialData);
        setServiceUnavailable(false);
        return;
      }

      setLoading(true);
      try {
        const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("Discovery request failed");
        const body = await response.json() as { success?: boolean; data?: StartupDirectoryData };
        if (!body.success || !body.data) throw new Error("Discovery response unavailable");
        setDirectory(body.data);
        setServiceUnavailable(false);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setServiceUnavailable(true);
        setDirectory(initialData);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [district, industry, initialData, page, search, sort, verification]);

  const selectedDistrict = useMemo(
    () => directory.districts.find((entry) => entry.slug === focusedDistrict) ?? null,
    [directory.districts, focusedDistrict],
  );
  const districtBySlug = useMemo(() => new Map(directory.districts.map((entry) => [entry.slug, entry])), [directory.districts]);
  const sceneData = useMemo(() => createStartupCitySceneData(directory.items, initialCity), [directory.items, initialCity]);
  const hasFilters = Boolean(search.trim()) || industry !== "all" || district !== "all" || verification !== "all";
  const matchingStartupIds = directory.items.map((startup) => startup.id);

  function clearFilters() {
    setSearch("");
    setIndustry("all");
    setDistrict("all");
    setFocusedDistrict(null);
    setVerification("all");
    setPage(1);
  }

  function selectDistrict(slug: string) {
    setFocusedDistrict(slug);
    setDistrict((current) => current === slug ? "all" : slug);
    setSelectedStartup(null);
    setSelectedBuildingId(null);
    setPage(1);
  }

  function focusStartup(startup: PublicStartup) {
    setView("3d");
    setFocusedDistrict(startup.districtSlug);
    setSelectedStartup(startup);
    setSelectedBuildingId(startup.cityBuilding?.id ?? null);
  }

  function selectBuilding(building: StartupCityBuilding) {
    setSelectedBuildingId(building.id);
    setSelectedStartup(building.startup);
    setFocusedDistrict(building.districtSlug);
  }

  return (
    <div className="startup-discovery">
      {heading && <div className="startup-directory-heading">
        <div><p className="startup-eyebrow"><span /> PUBLIC STARTUP DIRECTORY</p><h2>Find your next connection.</h2></div>
        <p className="startup-results-count">{loading ? "Updating…" : `${directory.total} public ${directory.total === 1 ? "startup" : "startups"}`}</p>
      </div>}

      <div className="startup-filter-bar">
        <label className="startup-search-field"><Search aria-hidden="true" size={18} /><span className="sr-only">Search startups</span><input onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search companies or industries" value={search} /></label>
        <label className="startup-select-field"><span className="sr-only">Filter by industry</span><select onChange={(event) => { setIndustry(event.target.value); setPage(1); }} value={industry}><option value="all">All industries</option>{STARTUP_INDUSTRIES.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="startup-select-field"><span className="sr-only">Filter by district</span><select onChange={(event) => { setDistrict(event.target.value); setFocusedDistrict(event.target.value === "all" ? null : event.target.value); setPage(1); }} value={district}><option value="all">All districts</option>{directory.districts.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label>
        <label className="startup-select-field startup-verification-filter"><span className="sr-only">Filter by verification</span><select onChange={(event) => { setVerification(event.target.value as StartupVerificationFilter); setPage(1); }} value={verification}><option value="all">Any verification</option><option value="verified">Verified</option><option value="not-verified">Not verified</option></select></label>
        <label className="startup-select-field startup-sort-field"><ArrowDownUp aria-hidden="true" size={15} /><span className="sr-only">Sort startups</span><select onChange={(event) => { setSort(event.target.value as "name" | "latest"); setPage(1); }} value={sort}><option value="latest">Latest</option><option value="name">Name A–Z</option></select></label>
      </div>

      <div className="startup-discovery-toolbar">
        <p><SlidersHorizontal aria-hidden="true" size={15} /> Browse the city or refine the directory</p>
        <div aria-label="Directory view" className="startup-view-toggle" role="group">
          <button aria-pressed={view === "3d"} onClick={() => setView("3d")} type="button"><Box aria-hidden="true" size={15} /> 3D City</button>
          <button aria-pressed={view === "map"} onClick={() => setView("map")} type="button"><MapIcon aria-hidden="true" size={15} /> Map</button>
          <button aria-pressed={view === "list"} onClick={() => setView("list")} type="button"><List aria-hidden="true" size={15} /> List</button>
        </div>
      </div>

      {serviceUnavailable && <p className="startup-inline-notice" role="status">The discovery service is temporarily unavailable. Showing the last available public results.</p>}

      {view === "3d" ? (
        <div className="startup-city-explorer">
          <StartupCity3D
            matchingStartupIds={matchingStartupIds}
            onBuildingSelect={selectBuilding}
            onDistrictSelect={selectDistrict}
            onFallback={() => setView("map")}
            onResetSelection={() => { setSelectedStartup(null); setSelectedBuildingId(null); setFocusedDistrict(null); }}
            sceneData={sceneData}
            selectedBuildingId={selectedBuildingId}
            selectedDistrict={focusedDistrict}
            selectedStartupId={selectedStartup?.id ?? null}
          />
          <aside className="startup-city-inspector" aria-live="polite">
            {selectedStartup ? <>
              <p className="startup-eyebrow"><span /> STARTUP PROFILE</p>
              <div className="startup-inspector-company">
                <span className="startup-inspector-logo">{selectedStartup.logoUrl ? <Image src={selectedStartup.logoUrl} alt="" width={46} height={46} unoptimized /> : <Building2 aria-hidden="true" size={24} />}</span>
                <div><h2>{selectedStartup.name}</h2><p>{selectedStartup.tagline}</p></div>
              </div>
              <div className="startup-inspector-tags"><span>{selectedStartup.industry}</span><span>{districtBySlug.get(selectedStartup.districtSlug)?.name ?? selectedStartup.districtSlug}</span><span>{selectedStartup.verified ? "Verified" : "Public profile"}</span></div>
              {selectedStartup.cityBuilding ? <p className="startup-inspector-note">This startup has a published city building. Select it in the scene to refocus.</p> : <p className="startup-inspector-note">This public startup does not have a city building assignment yet.</p>}
              <Link className="startup-inspector-link" href={`/startup/${selectedStartup.slug}`}>Open public profile <span aria-hidden="true">↗</span></Link>
            </> : selectedDistrict ? <>
              <p className="startup-eyebrow"><span /> {selectedDistrict.industry.toUpperCase()} DISTRICT</p>
              <h2>{selectedDistrict.name}</h2>
              <p>{selectedDistrict.description}</p>
              <div className="startup-panel-stat"><strong>{selectedDistrict.startupCount}</strong><span>approved public startups</span></div>
              <p className="startup-inspector-note">Buildings in the scene are city templates. Startup profiles appear here only after they are publicly approved and placed.</p>
              <Link className="startup-text-link" href={`/startup-hub/district/${selectedDistrict.slug}`}>Open district <span aria-hidden="true">↗</span></Link>
            </> : <>
              <p className="startup-eyebrow"><span /> CITY OVERVIEW</p>
              <h2>Explore the Startup Hub city</h2>
              <p>Choose a district or a listed company to focus the scene. Orbit, zoom, and pan to move around the city.</p>
              <div className="startup-inspector-stats"><span><strong>{sceneData.districts.length}</strong> districts</span><span><strong>{directory.total}</strong> public profiles</span></div>
              {directory.items.length ? <div className="startup-city-company-list">{directory.items.slice(0, 4).map((startup) => <button key={startup.id} onClick={() => focusStartup(startup)} type="button"><span>{startup.name}<small>{startup.industry} · {districtBySlug.get(startup.districtSlug)?.name}</small></span><span aria-hidden="true">↗</span></button>)}</div> : <p className="startup-inspector-note">There are no approved public startup profiles yet. The city is ready for real directory data.</p>}
            </>}
          </aside>
        </div>
      ) : view === "map" ? (
        <div className="startup-explore-grid">
          <div className="startup-map-frame"><StartupCityMap districts={directory.districts} onSelect={(slug) => selectDistrict(slug)} selectedSlug={focusedDistrict} /></div>
          <aside className="startup-district-panel">
            <p className="startup-eyebrow"><span /> {selectedDistrict ? selectedDistrict.industry.toUpperCase() : "CITY DISTRICTS"}</p>
            <h2>{selectedDistrict?.name ?? "Choose a district"}</h2>
            <p>{selectedDistrict?.description ?? "Select an area on the district map to explore its industry and public startup count."}</p>
            <div className="startup-panel-stat"><strong>{selectedDistrict?.startupCount ?? directory.districts.reduce((sum, entry) => sum + entry.startupCount, 0)}</strong><span>approved public startups</span></div>
            {selectedDistrict && <><button className="startup-inspector-action" onClick={() => setView("3d")} type="button"><Compass aria-hidden="true" size={15} /> View in 3D city</button><Link className="startup-text-link" href={`/startup-hub/district/${selectedDistrict.slug}`}>Open district <span aria-hidden="true">↗</span></Link></>}
            {directory.items.length > 0 ? <div className="startup-map-featured">{directory.items.slice(0, 2).map((startup) => <StartupCard key={startup.id} startup={startup} district={districtBySlug.get(startup.districtSlug)} onFocus={focusStartup} />)}</div> : <p className="startup-map-empty">{selectedDistrict ? "No approved startup profiles have been published in this district yet." : "Public startup profiles will appear as they are approved and published."}</p>}
          </aside>
        </div>
      ) : (
        <div className="startup-results-area">
          {directory.items.length ? <div className="startup-card-grid">{directory.items.map((startup) => <StartupCard key={startup.id} startup={startup} district={districtBySlug.get(startup.districtSlug)} onFocus={focusStartup} />)}</div> : <div className="startup-empty-state"><span className="startup-empty-icon"><Sparkles aria-hidden="true" size={23} /></span><p className="startup-eyebrow"><span /> {hasFilters ? "NO MATCHES" : "DIRECTORY PREVIEW"}</p><h2>{hasFilters ? "No startups match these filters." : "Public profiles are on the way."}</h2><p>{hasFilters ? "Try a different search or clear some filters. We only show approved, public profiles." : "There are no approved startup profiles to show yet. The city is ready, and company listings will appear here when published."}</p>{hasFilters && <button className="startup-clear-button" onClick={clearFilters} type="button">Clear filters</button>}</div>}
          {directory.totalPages > 1 && <nav aria-label="Startup directory pages" className="startup-pagination"><button disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">Previous</button><span>Page {page} of {directory.totalPages}</span><button disabled={page >= directory.totalPages} onClick={() => setPage((current) => current + 1)} type="button">Next</button></nav>}
        </div>
      )}
    </div>
  );
}
