"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  MapPin,
  Palette,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Upload,
} from "lucide-react";
import Link from "next/link";
import {
  STARTUP_INDUSTRIES,
  type CityBuildingTemplate,
  type PublicCityDistrict,
  type PublicCityPlot,
  type PublicCityRoad,
  type PublicCitySnapshot,
} from "@imperiial/types";
import { getAdminFirebaseAuth } from "@/lib/firebase-client";
import { ownerRequest } from "@/app/admin/admin-client";
import { emptyCitySnapshot } from "@/lib/public-startups";

const OwnerBuildingPreview = dynamic(
  () => import("@/components/owner-building-preview").then((mod) => mod.OwnerBuildingPreview),
  {
    ssr: false,
    loading: () => <div className="portal-building-preview portal-building-preview-fallback"><p>Loading 3D building preview…</p></div>,
  },
);

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"]);
const MAX_OWNER_IMAGE_BYTES = 5 * 1024 * 1024;

function formatPortalAuthError(reason: unknown, fallback: string): string {
  if (reason instanceof FirebaseError) {
    if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(reason.code)) {
      return "The email or password is incorrect.";
    }
    if (reason.code === "auth/email-already-in-use") {
      return "An account with this email already exists. Switch to Owner Sign In instead.";
    }
    if (reason.code === "auth/weak-password") {
      return "Password must be at least 6 characters long.";
    }
    if (reason.code === "auth/invalid-email") {
      return "Enter a valid work email address.";
    }
    if (reason.code === "auth/too-many-requests") {
      return "Too many attempts. Wait a moment before trying again.";
    }
    if (reason.code === "auth/network-request-failed") {
      return "Firebase could not be reached. Check your network and try again.";
    }
  }
  return reason instanceof Error ? reason.message : fallback;
}

type OwnerProfile = {
  id: string;
  email: string;
  displayName: string | null;
  companyRole: string;
};

type OwnerMediaAsset = {
  id: string;
  label: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  publicUrl: string | null;
  isUploaded: boolean;
  createdAt: string;
};

type PendingBuildingReview = {
  nameboardText?: string;
  customColor?: string | null;
  logoMediaId?: string | null;
  customConfig?: Record<string, unknown>;
  submittedAt?: string;
};

type OwnerStartupState = {
  startup: {
    id: string;
    name: string;
    slug: string;
    tagline: string;
    description: string;
    industry: string;
    foundedYear: number | null;
    founderInfo: string;
    teamInfo: string;
    productsServices: string[];
    websiteUrl: string | null;
    socialLinks: Array<{ label: string; href: string }>;
    contactEmail: string;
    logoMediaId: string | null;
    coverMediaId: string | null;
    logoUrl: string | null;
    coverUrl: string | null;
    applicationStatus: "PENDING" | "INFO_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED";
    reviewNotes: string;
    requestedDistrictSlug: string | null;
    requestedPlotNotes: string;
    requestedTemplateId?: string | null;
    verified: boolean;
    isPublished: boolean;
  };
  plot: { id: string; plotNumber: string; status: string; width: number; depth: number; area: number } | null;
  district: { id: string; name: string; slug: string } | null;
  road: { id: string; displayName: string } | null;
  building: {
    id: string;
    nameboardText: string;
    customColor: string | null;
    logoMediaId: string | null;
    customConfig: {
      reviewStatus?: string;
      pendingReview?: PendingBuildingReview;
      [key: string]: unknown;
    } | null;
    isPublished: boolean;
  } | null;
  template: {
    id: string;
    name: string;
    key: CityBuildingTemplate;
    width: number;
    depth: number;
    height: number;
    floors: number;
    defaultColor: string;
    modelUrl?: string | null;
  } | null;
  requestedTemplate?: {
    id: string;
    name: string;
    key: string;
    category: string;
  } | null;
};

type StepId = 1 | 2 | 3 | 4 | 5;

function slugifyName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function fetchLiveCitySnapshot(): Promise<PublicCitySnapshot> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  if (!base) return emptyCitySnapshot();
  try {
    const response = await fetch(`${base}/public/startups/city`, { cache: "no-store" });
    if (!response.ok) return emptyCitySnapshot();
    const body = await response.json() as { success?: boolean; data?: PublicCitySnapshot };
    return body.success && body.data ? body.data : emptyCitySnapshot();
  } catch {
    return emptyCitySnapshot();
  }
}

export default function StartupOwnerPortalPage() {
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [portalData, setPortalData] = useState<OwnerStartupState | null>(null);
  const [mediaAssets, setMediaAssets] = useState<OwnerMediaAsset[]>([]);
  const [citySnapshot, setCitySnapshot] = useState<PublicCitySnapshot>(() => emptyCitySnapshot());
  const [activeStep, setActiveStep] = useState<StepId>(1);

  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [companyRole, setCompanyRole] = useState("Founder");
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  // Profile form state (kept controlled so logo/cover uploads don't wipe edits)
  const [startupName, setStartupName] = useState("");
  const [startupSlug, setStartupSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [industry, setIndustry] = useState<string>(STARTUP_INDUSTRIES[0]);
  const [foundedYear, setFoundedYear] = useState("");
  const [founderInfo, setFounderInfo] = useState("");
  const [teamInfo, setTeamInfo] = useState("");
  const [productsText, setProductsText] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [socialUrl, setSocialUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [logoMediaId, setLogoMediaId] = useState<string | null>(null);
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [requestedDistrictSlug, setRequestedDistrictSlug] = useState("");
  const [requestedPlotNotes, setRequestedPlotNotes] = useState("");

  // Plot & building selection state
  const [districtFilter, setDistrictFilter] = useState("all");
  const [selectedPlotId, setSelectedPlotId] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [plotRequestNotes, setPlotRequestNotes] = useState("");

  // Building customization state
  const [nameboardText, setNameboardText] = useState("");
  const [customColor, setCustomColor] = useState("#397BFF");
  const [buildingLogoId, setBuildingLogoId] = useState<string | null>(null);
  const [accentBannerText, setAccentBannerText] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingPurpose, setUploadingPurpose] = useState<"logo" | "cover" | "building_logo" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const applyPortalState = useCallback((state: OwnerStartupState | null, me: OwnerProfile | null) => {
    setPortalData(state);
    if (!state) {
      if (me) setContactEmail(me.email);
      return;
    }
    const s = state.startup;
    setStartupName(s.name);
    setStartupSlug(s.slug);
    setSlugTouched(true);
    setTagline(s.tagline);
    setDescription(s.description);
    setIndustry(s.industry);
    setFoundedYear(s.foundedYear ? String(s.foundedYear) : "");
    setFounderInfo(s.founderInfo);
    setTeamInfo(s.teamInfo);
    setProductsText(s.productsServices.join("\n"));
    setWebsiteUrl(s.websiteUrl ?? "");
    setSocialUrl(s.socialLinks[0]?.href ?? "");
    setContactEmail(s.contactEmail || me?.email || "");
    setLogoMediaId(s.logoMediaId);
    setCoverMediaId(s.coverMediaId);
    setRequestedDistrictSlug(s.requestedDistrictSlug ?? "");
    setRequestedPlotNotes(s.requestedPlotNotes);
    if (s.requestedTemplateId) {
      setSelectedTemplateId(s.requestedTemplateId);
    }

    if (state.building) {
      const pending = state.building.customConfig?.pendingReview;
      setNameboardText(pending?.nameboardText ?? state.building.nameboardText ?? s.name);
      setCustomColor(pending?.customColor ?? state.building.customColor ?? state.template?.defaultColor ?? "#397BFF");
      setBuildingLogoId(pending?.logoMediaId ?? state.building.logoMediaId ?? s.logoMediaId);
      const pendingCustom = pending?.customConfig as Record<string, unknown> | undefined;
      const liveCustom = state.building.customConfig as Record<string, unknown> | undefined;
      setAccentBannerText(String(pendingCustom?.subtitle ?? liveCustom?.subtitle ?? ""));
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [city, me] = await Promise.all([
        fetchLiveCitySnapshot(),
        ownerRequest<OwnerProfile>("/auth/me").catch(() => null),
      ]);
      setCitySnapshot(city);
      if (city.templates.length > 0) {
        setSelectedTemplateId((current) => current || city.templates[0]?.id || "");
      }
      setOwner(me);
      if (!me) {
        setPortalData(null);
        setMediaAssets([]);
        setActiveStep(1);
        return;
      }
      const [startupState, mediaRows] = await Promise.all([
        ownerRequest<OwnerStartupState | null>("/startup").catch(() => null),
        ownerRequest<OwnerMediaAsset[]>("/media").catch(() => []),
      ]);
      applyPortalState(startupState, me);
      setMediaAssets(mediaRows);
      if (!startupState) {
        setActiveStep(2);
      } else if (!startupState.plot) {
        setActiveStep(3);
      } else if (startupState.building && startupState.startup.applicationStatus === "APPROVED") {
        setActiveStep(5);
      } else {
        setActiveStep(4);
      }
    } finally {
      setLoading(false);
    }
  }, [applyPortalState]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchLiveCitySnapshot(),
      ownerRequest<OwnerProfile>("/auth/me").catch(() => null),
    ])
      .then(async ([city, me]) => {
        if (!active) return;
        setCitySnapshot(city);
        setOwner(me);
        if (!me) {
          setPortalData(null);
          setMediaAssets([]);
          setActiveStep(1);
          return;
        }
        const [startupState, mediaRows] = await Promise.all([
          ownerRequest<OwnerStartupState | null>("/startup").catch(() => null),
          ownerRequest<OwnerMediaAsset[]>("/media").catch(() => []),
        ]);
        if (!active) return;
        applyPortalState(startupState, me);
        setMediaAssets(mediaRows);
        if (!startupState) setActiveStep(2);
        else if (!startupState.plot) setActiveStep(3);
        else if (startupState.building && startupState.startup.applicationStatus === "APPROVED") setActiveStep(5);
        else setActiveStep(4);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [applyPortalState]);

  async function exchangeSession(idToken: string) {
    await ownerRequest("/auth/session", {
      method: "POST",
      body: JSON.stringify({
        idToken,
        displayName: displayName.trim() || undefined,
        companyRole: companyRole.trim() || "Founder",
        createIfMissing: true,
      }),
    });
  }

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const auth = getAdminFirebaseAuth();
      const credential = mode === "register"
        ? await createUserWithEmailAndPassword(auth, email.trim(), password)
        : await signInWithEmailAndPassword(auth, email.trim(), password);

      if (!credential.user.emailVerified) {
        if (mode === "register") {
          await sendEmailVerification(credential.user).catch(() => undefined);
        }
        setPendingVerificationEmail(credential.user.email ?? email.trim());
        setNotice("Verification email required. Check your inbox and verify your address before entering the Startup Owner Portal.");
        return;
      }

      const idToken = await credential.user.getIdToken();
      await exchangeSession(idToken);
      await signOut(auth).catch(() => undefined);
      setPassword("");
      setPendingVerificationEmail(null);
      await refreshAll();
    } catch (reason) {
      setError(formatPortalAuthError(reason, "Authentication failed."));
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordReset() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your founder/work email address above first to receive a password reset link.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const auth = getAdminFirebaseAuth();
      await sendPasswordResetEmail(auth, cleanEmail);
      setNotice(`If an account exists for ${cleanEmail}, Firebase sent a password reset link to your inbox.`);
    } catch (reason) {
      setError(formatPortalAuthError(reason, "Could not send password reset email."));
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    setBusy(true);
    setError("");
    try {
      const auth = getAdminFirebaseAuth();
      if (!auth.currentUser) {
        throw new Error("Sign in again with your email and password to resend verification.");
      }
      await sendEmailVerification(auth.currentUser);
      setNotice("Verification email sent. Open the link in your inbox, then click Check Verification.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not resend verification email.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckVerification() {
    setBusy(true);
    setError("");
    try {
      const auth = getAdminFirebaseAuth();
      if (!auth.currentUser) {
        throw new Error("Sign in again with your email and password.");
      }
      await auth.currentUser.reload();
      if (!auth.currentUser.emailVerified) {
        setError("Email is not verified yet. Open the verification link sent to your inbox and try again.");
        return;
      }
      const idToken = await auth.currentUser.getIdToken(true);
      await exchangeSession(idToken);
      await signOut(auth).catch(() => undefined);
      setPassword("");
      setPendingVerificationEmail(null);
      setNotice("Email verified and portal session created.");
      await refreshAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Verification check failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await ownerRequest("/auth/logout", { method: "POST", body: "{}" }).catch(() => undefined);
    setOwner(null);
    setPortalData(null);
    setMediaAssets([]);
    setPendingVerificationEmail(null);
    setActiveStep(1);
  }

  async function handleOwnerImageUpload(purpose: "logo" | "cover" | "building_logo", event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setError("Unsupported file format. Upload JPEG, PNG, GIF, WebP, or AVIF raster images only (SVG and executables are blocked).");
      return;
    }
    if (file.size <= 0 || file.size > MAX_OWNER_IMAGE_BYTES) {
      setError("Owner images must be 5 MB or smaller.");
      return;
    }

    setUploadingPurpose(purpose);
    setError("");
    setNotice("");
    try {
      const signed = await ownerRequest<{ asset: OwnerMediaAsset; uploadUrl: string }>("/media/upload", {
        method: "POST",
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          purpose,
        }),
      });

      const putResponse = await fetch(signed.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!putResponse.ok) {
        throw new Error(`Image upload to storage failed (${putResponse.status}).`);
      }

      const verifiedAsset = await ownerRequest<OwnerMediaAsset>(`/media/${signed.asset.id}/complete`, {
        method: "POST",
        body: "{}",
      });
      setMediaAssets((prev) => [verifiedAsset, ...prev.filter((item) => item.id !== verifiedAsset.id)]);
      if (purpose === "logo") setLogoMediaId(verifiedAsset.id);
      if (purpose === "cover") setCoverMediaId(verifiedAsset.id);
      if (purpose === "building_logo") setBuildingLogoId(verifiedAsset.id);
      setNotice(`Uploaded ${verifiedAsset.filename} (${Math.round(verifiedAsset.sizeBytes / 1024)} KB). Save your form to apply changes.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Image upload failed.");
    } finally {
      setUploadingPurpose(null);
    }
  }

  async function saveStartup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedSocial = socialUrl.trim();
    const payload = {
      name: startupName.trim(),
      slug: startupSlug.trim(),
      tagline: tagline.trim(),
      description: description.trim(),
      industry,
      foundedYear: foundedYear.trim() ? Number(foundedYear) : null,
      founderInfo: founderInfo.trim(),
      teamInfo: teamInfo.trim(),
      productsServices: productsText.split("\n").map((s) => s.trim()).filter(Boolean),
      websiteUrl: websiteUrl.trim() || null,
      socialLinks: trimmedSocial ? [{ label: "Social", href: trimmedSocial }] : [],
      contactEmail: contactEmail.trim(),
      logoMediaId: logoMediaId || null,
      coverMediaId: coverMediaId || null,
      requestedDistrictSlug: requestedDistrictSlug || null,
      requestedPlotNotes: requestedPlotNotes.trim(),
    };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (portalData?.startup) {
        await ownerRequest("/startup", { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Company profile saved. Any approved profile updates require administrator review before republishing.");
      } else {
        await ownerRequest("/startup", { method: "POST", body: JSON.stringify(payload) });
        setNotice("Company profile submitted for administrator review. Next, request an available city plot.");
        setActiveStep(3);
      }
      await refreshAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Startup details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePlotRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPlotId) {
      setError("Select an available plot first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await ownerRequest("/startup/plot-request", {
        method: "POST",
        body: JSON.stringify({
          plotId: selectedPlotId,
          templateId: selectedTemplateId || null,
          notes: plotRequestNotes.trim(),
        }),
      });
      setNotice("Plot and building model request submitted as PENDING_APPROVAL. An administrator will verify and allocate your building.");
      setSelectedPlotId("");
      setPlotRequestNotes("");
      await refreshAll();
      setActiveStep(4);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Plot request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await ownerRequest("/startup/building", {
        method: "PATCH",
        body: JSON.stringify({
          nameboardText: nameboardText.trim(),
          customColor: customColor.trim() || null,
          logoMediaId: buildingLogoId || null,
          customConfig: accentBannerText.trim() ? { subtitle: accentBannerText.trim() } : {},
        }),
      });
      setNotice("Building customization saved as PENDING_REVIEW. An administrator will review before updating the public 3D city.");
      await refreshAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Building update failed.");
    } finally {
      setBusy(false);
    }
  }

  const districtMap = useMemo(() => {
    const map = new Map<string, PublicCityDistrict>();
    for (const d of citySnapshot.districts) map.set(d.id, d);
    return map;
  }, [citySnapshot.districts]);

  const roadMap = useMemo(() => {
    const map = new Map<string, PublicCityRoad>();
    for (const r of citySnapshot.roads) map.set(r.id, r);
    return map;
  }, [citySnapshot.roads]);

  const availablePlots = useMemo<PublicCityPlot[]>(() => {
    return citySnapshot.plots.filter((plot) => {
      if (plot.status !== "AVAILABLE") return false;
      if (districtFilter === "all") return true;
      const dist = districtMap.get(plot.districtId);
      return dist?.slug === districtFilter || plot.districtSlug === districtFilter;
    });
  }, [citySnapshot.plots, districtFilter, districtMap]);

  const mediaUrlMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const asset of mediaAssets) {
      if (asset.publicUrl) map.set(asset.id, asset.publicUrl);
    }
    return map;
  }, [mediaAssets]);

  const completionScore = useMemo(() => {
    if (!portalData?.startup) return 0;
    const s = portalData.startup;
    const checks = [
      Boolean(s.name && s.tagline),
      Boolean(s.description),
      Boolean(s.founderInfo || s.productsServices.length),
      Boolean(s.logoMediaId || s.coverMediaId),
      Boolean(portalData.plot),
      Boolean(s.applicationStatus === "APPROVED"),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [portalData]);

  const steps: Array<{ id: StepId; label: string; done: boolean }> = [
    { id: 1, label: "1. Account & Verify", done: Boolean(owner) },
    { id: 2, label: "2. Company Profile", done: Boolean(portalData?.startup) },
    { id: 3, label: "3. Plot Request", done: Boolean(portalData?.plot) },
    { id: 4, label: "4. Review Status", done: Boolean(portalData?.startup.applicationStatus === "APPROVED") },
    { id: 5, label: "5. Building 3D", done: Boolean(portalData?.building?.isPublished) },
  ];

  const previewBuildingLogoUrl =
    (buildingLogoId ? mediaUrlMap.get(buildingLogoId) : null) ?? portalData?.startup.logoUrl ?? null;

  return (
    <div className="startup-hub-page startup-subpage">
      <section className="startup-subpage-hero">
        <div className="container">
          <p className="startup-eyebrow"><span /> STARTUP OWNER PORTAL</p>
          <h1>Build your <span>city presence.</span></h1>
          <p>Verify your founder account, complete your company dossier, upload brand assets, request an available plot, and preview your 3D building before publication.</p>
        </div>
      </section>

      <section className="startup-explorer-section">
        <div className="container">
          {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
          {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}

          <nav className="portal-stepper" aria-label="Startup onboarding steps">
            {steps.map((step) => {
              const disabled = step.id > 1 && !owner;
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveStep(step.id)}
                  className={`portal-step ${activeStep === step.id ? "is-active" : ""} ${step.done ? "is-done" : ""}`}
                >
                  {step.done ? <CheckCircle2 size={14} /> : <Clock size={14} />}
                  <span>{step.label}</span>
                </button>
              );
            })}
          </nav>

          {loading ? (
            <div className="cms-loading"><span className="admin-gate-spinner" /> Checking owner portal session…</div>
          ) : !owner || activeStep === 1 ? (
            <div className="portal-auth-grid">
              {!owner ? (
                <form className="cms-panel portal-auth-card" onSubmit={(e) => void handleAuth(e)}>
                  <div className="portal-mode-tabs">
                    <button type="button" className={mode === "signin" ? "is-active" : ""} onClick={() => setMode("signin")}>Owner Sign In</button>
                    <button type="button" className={mode === "register" ? "is-active" : ""} onClick={() => setMode("register")}>Register Startup</button>
                  </div>
                  <div className="cms-form-grid">
                    {mode === "register" && (
                      <>
                        <label className="cms-field"><span>Your Full Name</span><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required /></label>
                        <label className="cms-field"><span>Company Role</span><input value={companyRole} onChange={(e) => setCompanyRole(e.target.value)} required /></label>
                      </>
                    )}
                    <label className="cms-field is-wide"><span>Founder / Work Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="founder@company.com" required /></label>
                    <label className="cms-field is-wide">
                      <span>Password</span>
                      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} placeholder="At least 8 characters" required />
                      <small>Minimum 8 characters required.</small>
                    </label>
                  </div>
                  {error && <p className="cms-alert cms-alert-error" role="alert">{error}</p>}
                  {notice && <p className="cms-alert cms-alert-success" role="status">{notice}</p>}
                  <button className="admin-primary-button" disabled={busy} type="submit">
                    <KeyRound size={15} /> {busy ? "Authenticating…" : mode === "register" ? "Create Account & Send Verification" : "Sign In to Portal"}
                  </button>
                  {mode === "signin" && (
                    <button
                      type="button"
                      className="admin-secondary-button"
                      disabled={busy}
                      onClick={() => void handlePasswordReset()}
                    >
                      Forgot Password? Send Reset Email
                    </button>
                  )}

                  {pendingVerificationEmail && (
                    <div className="portal-verify-box" role="status">
                      <AlertCircle size={16} />
                      <div>
                        <strong>Email verification required for {pendingVerificationEmail}</strong>
                        <p>Open the verification email sent by Firebase, then verify status to create your session cookie.</p>
                        <div className="portal-verify-actions">
                          <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void handleCheckVerification()}>
                            Check Verification &amp; Continue
                          </button>
                          <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => void handleResendVerification()}>
                            Resend Verification Email
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </form>
              ) : (
                <section className="cms-panel portal-auth-card">
                  <p className="admin-kicker">VERIFIED OWNER SESSION</p>
                  <h2>{owner.displayName || owner.email}</h2>
                  <p className="cms-help-note">Email verified: <strong>{owner.email}</strong> • Role: {owner.companyRole}</p>
                  <div className="cms-form-actions">
                    <button type="button" className="admin-primary-button" onClick={() => setActiveStep(2)}>Continue to Company Profile</button>
                    <button type="button" className="admin-secondary-button" onClick={() => void handleLogout()}><LogOut size={15} /> Sign Out</button>
                  </div>
                </section>
              )}

              <aside className="cms-panel portal-guide-card">
                <p className="admin-kicker">STARTUP ONBOARDING WORKFLOW</p>
                <h2>5-Step City Entry</h2>
                <ol>
                  <li>Verify your founder email via Firebase Authentication.</li>
                  <li>Complete your company profile and upload PNG/JPEG/WebP brand assets (max 5 MB).</li>
                  <li>Choose a city district and request an available plot in Startup City.</li>
                  <li>Track administrator approval and verification feedback in real time.</li>
                  <li>Preview and customize your assigned 3D building before city publication.</li>
                </ol>
              </aside>
            </div>
          ) : (
            <div className="portal-workspace">
              <div className="portal-dashboard-summary">
                <div className="portal-summary-stat">
                  <span>Signed In</span>
                  <strong>{owner.displayName || owner.email}</strong>
                </div>
                <div className="portal-summary-stat">
                  <span>Application Status</span>
                  <strong className="cms-status-pill is-published">{portalData?.startup.applicationStatus ?? "DRAFT"}</strong>
                </div>
                <div className="portal-summary-stat">
                  <span>City Plot</span>
                  <strong>{portalData?.plot ? `${portalData.plot.plotNumber} (${portalData.plot.status})` : "Unassigned"}</strong>
                </div>
                <div className="portal-summary-stat">
                  <span>Profile Readiness</span>
                  <strong>{completionScore}%</strong>
                </div>
                <div className="portal-summary-actions">
                  <button className="admin-secondary-button" type="button" onClick={() => void refreshAll()}>
                    <RefreshCw size={15} /> Refresh
                  </button>
                  <button className="admin-secondary-button" type="button" onClick={() => void handleLogout()}>
                    <LogOut size={15} /> Sign Out
                  </button>
                </div>
              </div>

              {activeStep === 2 && (
                <section className="cms-panel">
                  <p className="admin-kicker">STEP 2 • COMPANY DOSSIER &amp; MEDIA</p>
                  <h2>{portalData?.startup ? "Edit Startup Profile" : "Register Your Startup Profile"}</h2>
                  <p className="cms-help-note">
                    {portalData?.startup.applicationStatus === "APPROVED"
                      ? "Editing an approved profile moves your record back to PENDING until an administrator re-approves the changes."
                      : "All startups remain private until an administrator approves and publishes your dossier."}
                  </p>

                  <div className="portal-upload-grid">
                    <div className="portal-upload-card">
                      <div>
                        <strong><ImageIcon size={15} /> Startup Logo</strong>
                        <small>PNG, JPEG, WebP, GIF, or AVIF (max 5 MB)</small>
                      </div>
                      <label className="admin-secondary-button portal-upload-trigger">
                        <Upload size={14} /> {uploadingPurpose === "logo" ? "Uploading…" : "Upload Logo"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                          disabled={uploadingPurpose !== null}
                          onChange={(e) => void handleOwnerImageUpload("logo", e)}
                          hidden
                        />
                      </label>
                      <select value={logoMediaId ?? ""} onChange={(e) => setLogoMediaId(e.target.value || null)}>
                        <option value="">No logo selected</option>
                        {mediaAssets.filter((m) => m.isUploaded).map((m) => (
                          <option key={m.id} value={m.id}>{m.filename} ({Math.round(m.sizeBytes / 1024)} KB)</option>
                        ))}
                      </select>
                    </div>

                    <div className="portal-upload-card">
                      <div>
                        <strong><ImageIcon size={15} /> Cover Banner</strong>
                        <small>Wide header artwork (max 5 MB, raster images only)</small>
                      </div>
                      <label className="admin-secondary-button portal-upload-trigger">
                        <Upload size={14} /> {uploadingPurpose === "cover" ? "Uploading…" : "Upload Cover"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                          disabled={uploadingPurpose !== null}
                          onChange={(e) => void handleOwnerImageUpload("cover", e)}
                          hidden
                        />
                      </label>
                      <select value={coverMediaId ?? ""} onChange={(e) => setCoverMediaId(e.target.value || null)}>
                        <option value="">No cover selected</option>
                        {mediaAssets.filter((m) => m.isUploaded).map((m) => (
                          <option key={m.id} value={m.id}>{m.filename} ({Math.round(m.sizeBytes / 1024)} KB)</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <form className="cms-form-grid" onSubmit={(e) => void saveStartup(e)}>
                    <label className="cms-field">
                      <span>Startup Name *</span>
                      <input
                        value={startupName}
                        onChange={(e) => {
                          setStartupName(e.target.value);
                          if (!slugTouched) setStartupSlug(slugifyName(e.target.value));
                        }}
                        required
                      />
                    </label>
                    <label className="cms-field">
                      <span>URL Slug *</span>
                      <input
                        value={startupSlug}
                        onChange={(e) => {
                          setSlugTouched(true);
                          setStartupSlug(e.target.value);
                        }}
                        pattern="[a-z0-9-]+"
                        required
                      />
                    </label>
                    <label className="cms-field is-wide"><span>Tagline *</span><input value={tagline} onChange={(e) => setTagline(e.target.value)} minLength={5} required /></label>
                    <label className="cms-field">
                      <span>Industry</span>
                      <select value={industry} onChange={(e) => setIndustry(e.target.value)}>
                        {STARTUP_INDUSTRIES.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
                      </select>
                    </label>
                    <label className="cms-field"><span>Founded Year</span><input type="number" min={1900} max={2100} value={foundedYear} onChange={(e) => setFoundedYear(e.target.value)} /></label>
                    <label className="cms-field"><span>Website URL (https://)</span><input type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://yourstartup.example" /></label>
                    <label className="cms-field"><span>Social Link (https://)</span><input type="url" value={socialUrl} onChange={(e) => setSocialUrl(e.target.value)} placeholder="https://linkedin.com/company/..." /></label>
                    <label className="cms-field is-wide"><span>Company Description</span><textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
                    <label className="cms-field"><span>Founder Information</span><textarea rows={3} value={founderInfo} onChange={(e) => setFounderInfo(e.target.value)} /></label>
                    <label className="cms-field"><span>Team Overview</span><textarea rows={3} value={teamInfo} onChange={(e) => setTeamInfo(e.target.value)} /></label>
                    <label className="cms-field is-wide"><span>Products &amp; Services (one per line)</span><textarea rows={3} value={productsText} onChange={(e) => setProductsText(e.target.value)} /></label>
                    <label className="cms-field"><span>Public Contact Email</span><input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} /></label>
                    <label className="cms-field">
                      <span>Preferred City District</span>
                      <select value={requestedDistrictSlug} onChange={(e) => setRequestedDistrictSlug(e.target.value)}>
                        <option value="">No preference</option>
                        {citySnapshot.districts.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
                      </select>
                    </label>
                    <label className="cms-field is-wide"><span>Plot &amp; Location Notes</span><input value={requestedPlotNotes} onChange={(e) => setRequestedPlotNotes(e.target.value)} placeholder="Optional district or sizing preferences" /></label>
                    <div className="cms-form-actions">
                      <button className="admin-primary-button" disabled={busy} type="submit">
                        <Rocket size={15} /> {busy ? "Saving…" : portalData?.startup ? "Save Profile Changes" : "Save & Continue to Plot Request"}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {activeStep === 3 && (
                <section className="cms-panel">
                  <p className="admin-kicker">STEP 3 • CITY DISTRICT &amp; PLOT REQUEST</p>
                  <h2>Select an Available City Plot</h2>
                  {!portalData?.startup ? (
                    <div className="portal-verify-box">
                      <AlertCircle size={16} />
                      <div>
                        <strong>Complete Step 2 first</strong>
                        <p>Create your company profile before requesting a plot inside Startup City.</p>
                        <button type="button" className="admin-primary-button" onClick={() => setActiveStep(2)}>Go to Company Profile</button>
                      </div>
                    </div>
                  ) : portalData.plot ? (
                    <div className="portal-verify-box">
                      <MapPin size={16} />
                      <div>
                        <strong>Plot {portalData.plot.plotNumber} ({portalData.plot.status})</strong>
                        <p>
                          District: {portalData.district?.name ?? "Assigned"} • Road: {portalData.road?.displayName ?? "Main"} • Footprint: {portalData.plot.width}m × {portalData.plot.depth}m ({portalData.plot.area} m²)
                        </p>
                        <p>Owners cannot change or self-assign another plot while a plot request or allocation is active. Contact an administrator if relocation is needed.</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="cms-media-tools">
                        <label>
                          <span>Filter by District</span>
                          <select value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)}>
                            <option value="all">All Districts ({citySnapshot.districts.length})</option>
                            {citySnapshot.districts.map((d) => <option key={d.id} value={d.slug}>{d.name}</option>)}
                          </select>
                        </label>
                      </div>

                      {availablePlots.length === 0 ? (
                        <div className="cms-empty">
                          <MapPin size={20} />
                          <strong>No AVAILABLE plots currently open</strong>
                          <span>Ask a City Manager to open plots, or proceed with your district preference on Step 2.</span>
                        </div>
                      ) : (
                        <form onSubmit={(e) => void handlePlotRequest(e)}>
                          <div className="portal-plot-grid">
                            {availablePlots.map((plot) => {
                              const dist = districtMap.get(plot.districtId);
                              const road = plot.roadId ? roadMap.get(plot.roadId) : null;
                              const isSelected = selectedPlotId === plot.id;
                              return (
                                <button
                                  key={plot.id}
                                  type="button"
                                  className={`portal-plot-card ${isSelected ? "is-selected" : ""}`}
                                  onClick={() => setSelectedPlotId(plot.id)}
                                >
                                  <div className="portal-plot-card-head">
                                    <strong>Plot {plot.plotNumber}</strong>
                                    <span className="cms-status-pill is-published">{plot.status}</span>
                                  </div>
                                  <small>{dist?.name ?? plot.districtSlug ?? "District"}</small>
                                  <small>{road?.displayName ?? "City Road"} • {plot.width}m × {plot.depth}m ({plot.area} m²)</small>
                                </button>
                              );
                            })}
                          </div>
                          <div className="portal-building-picker">
                            <div className="portal-picker-heading">
                              <strong>Select Listed Building Model (Optional)</strong>
                              <small>Choose from building models published by the Imperiial City administrator. Your selection is sent with your plot request.</small>
                            </div>
                            {citySnapshot.templates.length === 0 ? (
                              <p className="portal-picker-empty">No listed building models loaded yet; an administrator will assign a building template during plot review.</p>
                            ) : (
                              <div className="portal-plot-grid">
                                {citySnapshot.templates.map((tpl) => {
                                  const isPicked = selectedTemplateId === tpl.id;
                                  return (
                                    <button
                                      key={tpl.id}
                                      type="button"
                                      className={`portal-plot-card portal-building-card ${isPicked ? "is-selected" : ""}`}
                                      onClick={() => setSelectedTemplateId(isPicked ? "" : tpl.id)}
                                    >
                                      <div className="portal-plot-card-head">
                                        <strong>{tpl.name}</strong>
                                        <span className="portal-building-color" style={{ backgroundColor: tpl.defaultColor }} title={tpl.defaultColor} />
                                      </div>
                                      <small>
                                        <Building2 size={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
                                        {tpl.category} • {tpl.modelUrl ? "Custom 3D GLB" : "Glass Architecture"}
                                      </small>
                                      <small>{tpl.width}m × {tpl.depth}m × {tpl.height}m ({tpl.floors} floors)</small>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <div className="cms-form-grid" style={{ marginTop: "1rem" }}>
                            <label className="cms-field is-wide">
                              <span>Request Rationale for City Manager</span>
                              <input
                                value={plotRequestNotes}
                                onChange={(e) => setPlotRequestNotes(e.target.value)}
                                placeholder="Why this district, plot footprint, and building fit your company"
                              />
                            </label>
                            <div className="cms-form-actions">
                              <button type="submit" className="admin-primary-button" disabled={busy || !selectedPlotId}>
                                <MapPin size={15} /> {busy ? "Submitting…" : "Request Selected Plot & Building"}
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
                    </>
                  )}
                </section>
              )}

              {activeStep === 4 && (
                <section className="cms-panel">
                  <p className="admin-kicker">STEP 4 • APPLICATION LIFECYCLE</p>
                  <h2>Application Review &amp; City Placement</h2>
                  {!portalData?.startup ? (
                    <div className="cms-empty">
                      <Rocket size={20} />
                      <strong>No application submitted yet</strong>
                      <span>Start in Step 2 to submit your startup dossier.</span>
                    </div>
                  ) : (
                    <>
                      <div className="portal-status-timeline">
                        {[
                          { key: "SUBMITTED", label: "Submitted", active: true },
                          { key: "PENDING", label: "Under Review", active: ["PENDING", "INFO_REQUESTED", "APPROVED"].includes(portalData.startup.applicationStatus) },
                          { key: "APPROVED", label: "Approved", active: portalData.startup.applicationStatus === "APPROVED" },
                          { key: "PUBLISHED", label: "Published Live", active: portalData.startup.isPublished },
                        ].map((stage) => (
                          <div key={stage.key} className={`portal-timeline-node ${stage.active ? "is-done" : ""}`}>
                            <CheckCircle2 size={15} />
                            <span>{stage.label}</span>
                          </div>
                        ))}
                      </div>

                      <div className="portal-status-grid">
                        <div className="portal-status-card">
                          <span>Review Status</span>
                          <p>
                            <strong className="cms-status-pill is-published">{portalData.startup.applicationStatus}</strong>{" "}
                            {portalData.startup.verified && <span className="cms-status-pill is-published"><BadgeCheck size={13} /> Verified</span>}
                          </p>
                          <p>{portalData.startup.reviewNotes || "No administrator feedback posted yet."}</p>
                        </div>

                        <div className="portal-status-card">
                          <span>Assigned City Placement</span>
                          {portalData.plot ? (
                            <>
                              <p>
                                <strong>Plot {portalData.plot.plotNumber}</strong> ({portalData.plot.status}) in {portalData.district?.name ?? "District"} ({portalData.road?.displayName ?? "Main Road"})
                              </p>
                              <p>Building Model: {portalData.template?.name ?? portalData.requestedTemplate?.name ?? "Pending allocation"}</p>
                            </>
                          ) : (
                            <p>Preferred district: {portalData.startup.requestedDistrictSlug ?? "Not specified"}. Request an available plot in Step 3.</p>
                          )}
                          {portalData.startup.isPublished && (
                            <Link className="admin-primary-button" href={`/startup/${portalData.startup.slug}`} target="_blank">
                              View Public Profile
                            </Link>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </section>
              )}

              {activeStep === 5 && (
                <section className="cms-panel">
                  <p className="admin-kicker">STEP 5 • 3D BUILDING CUSTOMIZATION</p>
                  <h2>Customize &amp; Preview Your Building</h2>
                  {!portalData?.building || portalData.startup.applicationStatus !== "APPROVED" ? (
                    <div className="portal-verify-box">
                      <ShieldCheck size={16} />
                      <div>
                        <strong>Building customization unlocks after approval and plot allocation</strong>
                        <p>
                          Current status: {portalData?.startup.applicationStatus ?? "Not submitted"}.
                          Once approved and allocated a plot by a City Manager, you can customize your nameboard, brand color, and logo with live 3D preview here.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="portal-building-layout">
                      <OwnerBuildingPreview
                        template={portalData.template?.key ?? "startup-office"}
                        nameboardText={nameboardText || portalData.startup.name}
                        color={/^#[0-9a-fA-F]{6}$/.test(customColor) ? customColor : (portalData.template?.defaultColor ?? "#397BFF")}
                        districtSlug={portalData.district?.slug ?? portalData.startup.requestedDistrictSlug ?? "technology"}
                        logoUrl={previewBuildingLogoUrl}
                        modelUrl={portalData.template?.modelUrl}
                        startupName={portalData.startup.name}
                        dimensions={portalData.template ? {
                          width: portalData.template.width,
                          depth: portalData.template.depth,
                          height: portalData.template.height,
                          floors: portalData.template.floors,
                        } : undefined}
                      />

                      <form className="cms-form-grid" onSubmit={(e) => void saveBuilding(e)}>
                        {portalData.building.customConfig?.reviewStatus === "PENDING_REVIEW" && (
                          <div className="portal-verify-box is-wide" role="status">
                            <Clock size={16} />
                            <div>
                              <strong>Customization Pending Administrator Review</strong>
                              <p>Your latest edits are staged for review. The live city continues showing the last approved appearance until published.</p>
                            </div>
                          </div>
                        )}
                        <label className="cms-field is-wide">
                          <span>Building Nameboard Text *</span>
                          <input value={nameboardText} onChange={(e) => setNameboardText(e.target.value)} maxLength={180} required />
                        </label>
                        <label className="cms-field">
                          <span>Facade Accent Color (Hex)</span>
                          <div style={{ display: "flex", gap: "0.5rem" }}>
                            <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(customColor) ? customColor : "#397BFF"} onChange={(e) => setCustomColor(e.target.value)} style={{ width: 52, padding: 2 }} />
                            <input value={customColor} onChange={(e) => setCustomColor(e.target.value)} placeholder="#3ca8e6" pattern="^#[0-9a-fA-F]{6}$" />
                          </div>
                        </label>
                        <label className="cms-field">
                          <span>Nameboard Subtitle (Optional)</span>
                          <input value={accentBannerText} onChange={(e) => setAccentBannerText(e.target.value)} maxLength={80} placeholder="AI Systems Lab" />
                        </label>
                        <label className="cms-field is-wide">
                          <span>Building Logo Asset</span>
                          <select value={buildingLogoId ?? ""} onChange={(e) => setBuildingLogoId(e.target.value || null)}>
                            <option value="">Use startup default logo</option>
                            {mediaAssets.filter((m) => m.isUploaded).map((m) => (
                              <option key={m.id} value={m.id}>{m.filename}</option>
                            ))}
                          </select>
                        </label>
                        <div className="cms-field is-wide">
                          <label className="admin-secondary-button portal-upload-trigger">
                            <Upload size={14} /> {uploadingPurpose === "building_logo" ? "Uploading…" : "Upload New Building Logo"}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                              disabled={uploadingPurpose !== null}
                              onChange={(e) => void handleOwnerImageUpload("building_logo", e)}
                              hidden
                            />
                          </label>
                        </div>
                        <div className="cms-form-actions is-wide">
                          <button className="admin-primary-button" disabled={busy} type="submit">
                            <Palette size={15} /> {busy ? "Submitting…" : "Submit Customization for Review"}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
