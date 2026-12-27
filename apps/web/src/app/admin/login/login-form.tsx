"use client";

import { FirebaseError } from "firebase/app";
import { sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { ArrowLeft, Eye, EyeOff, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Auth } from "firebase/auth";
import { BrandMark } from "@/components/brand-logo";
import { useIsAdminPortalHost } from "@/components/use-is-admin-host";
import { getAdminFirebaseAuth } from "@/lib/firebase-client";

type ApiError = { success?: false; error?: { message?: string } };

function firebaseMessage(error: unknown): string {
  if (!(error instanceof FirebaseError)) return "We couldn't sign you in. Check your connection and try again.";

  if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(error.code)) {
    return "The email or password is incorrect.";
  }
  if (error.code === "auth/too-many-requests") {
    return "Too many sign-in attempts. Wait a little before trying again.";
  }
  if (error.code === "auth/network-request-failed") {
    return "Firebase couldn't be reached. Check your connection and try again.";
  }
  return "We couldn't sign you in. Check your details and try again.";
}

function AdminPortalIllustration() {
  return (
    <svg
      className="admin-login-artwork"
      viewBox="0 0 480 390"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="pedestalGlow" cx="50%" cy="65%" r="50%">
          <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#2563eb" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#081222" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cubeTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d8fbff" />
          <stop offset="50%" stopColor="#5eead4" />
          <stop offset="100%" stopColor="#00d4ff" />
        </linearGradient>
        <linearGradient id="cubeLeft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d355b" />
          <stop offset="100%" stopColor="#0d1a30" />
        </linearGradient>
        <linearGradient id="cubeRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#27477a" />
          <stop offset="100%" stopColor="#122340" />
        </linearGradient>
        <linearGradient id="discRim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.5" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.5" />
        </linearGradient>
      </defs>

      <ellipse cx="240" cy="245" rx="225" ry="135" fill="url(#pedestalGlow)" />

      {/* Pedestal Disc Base */}
      <ellipse cx="240" cy="306" rx="185" ry="52" fill="#091324" stroke="#1e3a63" strokeWidth="1.5" />
      <ellipse cx="240" cy="296" rx="185" ry="50" fill="#0f213d" stroke="url(#discRim)" strokeWidth="2.5" />
      <ellipse cx="240" cy="291" rx="158" ry="40" fill="#13294a" stroke="#38bdf8" strokeOpacity="0.28" />

      {/* Orbital Data Ring */}
      <ellipse
        cx="240"
        cy="210"
        rx="168"
        ry="52"
        stroke="#38bdf8"
        strokeOpacity="0.32"
        strokeWidth="1.4"
        strokeDasharray="6 6"
      />
      <circle cx="76" cy="202" r="4" fill="#67e8f9" />
      <circle cx="404" cy="218" r="4" fill="#38bdf8" />

      {/* Floating Holographic Code Symbols */}
      <text
        x="116"
        y="128"
        fill="#67e8f9"
        fillOpacity="0.72"
        fontFamily="ui-monospace, Menlo, monospace"
        fontWeight="700"
        fontSize="40"
        transform="rotate(-12 116 128)"
      >
        {"{ }"}
      </text>
      <text
        x="312"
        y="134"
        fill="#7dd3fc"
        fillOpacity="0.75"
        fontFamily="ui-monospace, Menlo, monospace"
        fontWeight="700"
        fontSize="38"
        transform="rotate(14 312 134)"
      >
        {"< >"}
      </text>

      {/* Back Center Cube */}
      <g transform="translate(240 124)">
        <polygon points="0,-28 46,-6 0,16 -46,-6" fill="url(#cubeTop)" />
        <polygon points="-46,-6 0,16 0,72 -46,50" fill="url(#cubeLeft)" stroke="#38bdf8" strokeOpacity="0.4" />
        <polygon points="46,-6 0,16 0,72 46,50" fill="url(#cubeRight)" stroke="#38bdf8" strokeOpacity="0.45" />
        <path d="M-32 16 H-12 V34 M-26 30 H-10" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 20 H34 M14 30 H28 M14 40 H36" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round" />
      </g>

      {/* Left Server Cube */}
      <g transform="translate(152 184)">
        <polygon points="0,-26 44,-5 0,16 -44,-5" fill="url(#cubeTop)" />
        <polygon points="-44,-5 0,16 0,70 -44,49" fill="url(#cubeLeft)" stroke="#38bdf8" strokeOpacity="0.4" />
        <polygon points="44,-5 0,16 0,70 44,49" fill="url(#cubeRight)" stroke="#38bdf8" strokeOpacity="0.45" />
        <path d="M-30 14 L-14 22 V42 M-24 28 V48" stroke="#67e8f9" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 20 L30 11 M12 31 L30 22 M12 42 L26 35" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
      </g>

      {/* Right Server Cube */}
      <g transform="translate(328 184)">
        <polygon points="0,-26 44,-5 0,16 -44,-5" fill="url(#cubeTop)" />
        <polygon points="-44,-5 0,16 0,70 -44,49" fill="url(#cubeLeft)" stroke="#38bdf8" strokeOpacity="0.4" />
        <polygon points="44,-5 0,16 0,70 44,49" fill="url(#cubeRight)" stroke="#38bdf8" strokeOpacity="0.45" />
        <path d="M-30 12 L-12 21 M-30 23 L-12 32 M-26 35 L-12 42" stroke="#67e8f9" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 22 V42 L30 34" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
      </g>

      {/* Front Center Cube */}
      <g transform="translate(240 226)">
        <polygon points="0,-24 42,-4 0,16 -42,-4" fill="url(#cubeTop)" />
        <polygon points="-42,-4 0,16 0,62 -42,42" fill="url(#cubeLeft)" stroke="#38bdf8" strokeOpacity="0.45" />
        <polygon points="42,-4 0,16 0,62 42,42" fill="url(#cubeRight)" stroke="#38bdf8" strokeOpacity="0.5" />
        <path d="M-28 14 L-12 22 M-28 26 L-12 34 M-22 36 L-12 41" stroke="#67e8f9" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 22 H30 M12 32 H26 M12 42 H32" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const isDedicatedAdminPortal = useIsAdminPortalHost();

  async function handlePasswordReset() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your administrator email above first to request a password reset.");
      return;
    }
    setError("");
    setResetMessage("");
    setLoading(true);
    try {
      const auth = getAdminFirebaseAuth();
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetMessage("If this administrator account exists in Firebase, a password reset link was sent.");
    } catch {
      setError("Could not send password reset email. Verify the address and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    let auth: Auth | null = null;
    try {
      auth = getAdminFirebaseAuth();
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await credential.user.getIdToken();
      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
      if (!apiBase) throw new Error("The admin API is not configured.");

      const response = await fetch(`${apiBase}/admin/auth/session`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Request": "1",
        },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as ApiError;
        throw new Error(result.error?.message || "This account isn't authorized for admin access.");
      }

      await signOut(auth).catch(() => undefined);
      setPassword("");
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (caught) {
      if (auth) await signOut(auth).catch(() => undefined);
      setError(caught instanceof Error && !(caught instanceof FirebaseError)
        ? caught.message
        : firebaseMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="admin-login-page">
      <div className="admin-login-split">
        {/* Left Visual & Brand Panel */}
        <div className="admin-login-showcase">
          <div className="admin-login-showcase-top">
            <Link className="admin-brand admin-login-showcase-brand" href="/admin/login" aria-label="Imperiial Control Center">
              <BrandMark className="admin-brand-mark" size={26} />
              <span>imperiial<span>.tech</span></span>
            </Link>
            <p className="admin-login-tagline">
              We at Imperiial build and scale smart software solutions together.
            </p>
          </div>

          <div className="admin-login-artwork-wrap">
            <AdminPortalIllustration />
          </div>
        </div>

        {/* Right Sign-In Card Panel */}
        <div className="admin-login-panel">
          <div className="admin-login-panel-top">
            <span className="admin-login-lang">Control Center · Secure</span>
          </div>

          <div className="admin-login-card">
            <div className="admin-login-welcome-row">
              <div className="admin-login-icon">
                <ShieldCheck aria-hidden="true" size={20} />
              </div>
              <div>
                <p className="admin-kicker">CONTROL CENTER</p>
                <span className="admin-login-welcome-text">Welcome back</span>
              </div>
            </div>

            <h1>Sign In</h1>
            <p className="admin-login-intro">Sign in with your provisioned administrator account.</p>

            <form className="admin-login-form" onSubmit={handleSubmit}>
              <label className="admin-field">
                <span>Email:</span>
                <input
                  autoComplete="username"
                  autoCapitalize="none"
                  disabled={loading}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@company.com"
                  required
                  type="email"
                  value={email}
                />
              </label>

              <label className="admin-field">
                <span>Password:</span>
                <span className="admin-password-wrap">
                  <input
                    autoComplete="current-password"
                    disabled={loading}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="admin-password-toggle"
                    disabled={loading}
                    onClick={() => setShowPassword((shown) => !shown)}
                    type="button"
                  >
                    {showPassword ? <EyeOff aria-hidden="true" size={17} /> : <Eye aria-hidden="true" size={17} />}
                  </button>
                </span>
              </label>

              <p aria-live="polite" className={error ? "admin-form-error is-visible" : "admin-form-error"}>
                {error || " "}
              </p>
              {resetMessage && <p className="cms-alert cms-alert-success" role="status">{resetMessage}</p>}

              <div className="admin-login-btn-row">
                <button className="admin-submit" disabled={loading} type="submit">
                  {loading ? <LoaderCircle aria-hidden="true" className="admin-spinner" size={16} /> : null}
                  {loading ? "Verifying…" : "Sign In"}
                </button>

                <button
                  className="admin-forgot-btn"
                  disabled={loading}
                  onClick={() => void handlePasswordReset()}
                  type="button"
                >
                  <KeyRound aria-hidden="true" size={14} />
                  <span>Forgot Password</span>
                </button>
              </div>
            </form>

            <div className="admin-login-assurance">
              <span className="admin-assurance-dot" aria-hidden="true" />
              <span>Protected administrator access</span>
            </div>

            {!isDedicatedAdminPortal && (
              <Link className="admin-back-link" href="/">
                <ArrowLeft aria-hidden="true" size={14} /> Back to Imperiial.tech
              </Link>
            )}
          </div>

          <p className="admin-login-footer">© {new Date().getFullYear()} Imperiial.tech · Authorized personnel only</p>
        </div>
      </div>
    </section>
  );
}
