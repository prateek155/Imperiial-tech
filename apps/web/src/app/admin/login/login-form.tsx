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
      <div className="admin-login-orbit admin-login-orbit-one" aria-hidden="true" />
      <div className="admin-login-orbit admin-login-orbit-two" aria-hidden="true" />
      <div className="admin-login-wrap">
        <Link className="admin-brand" href="/admin/login" aria-label="Imperiial Control Center">
          <BrandMark className="admin-brand-mark" size={24} />
          <span>imperiial<span>.tech</span></span>
        </Link>

        <div className="admin-login-card">
          <div className="admin-login-icon"><ShieldCheck aria-hidden="true" size={22} /></div>
          <p className="admin-kicker">CONTROL CENTER</p>
          <h1>Welcome back</h1>
          <p className="admin-login-intro">Sign in with your provisioned administrator account.</p>

          <form className="admin-login-form" onSubmit={handleSubmit}>
            <label className="admin-field">
              <span>Email address</span>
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
              <span>Password</span>
              <span className="admin-password-wrap">
                <input
                  autoComplete="current-password"
                  disabled={loading}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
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

            <button className="admin-submit" disabled={loading} type="submit">
              {loading ? <LoaderCircle aria-hidden="true" className="admin-spinner" size={17} /> : <KeyRound aria-hidden="true" size={16} />}
              {loading ? "Verifying access…" : "Sign in securely"}
            </button>

            <button
              className="admin-secondary-button"
              disabled={loading}
              onClick={() => void handlePasswordReset()}
              type="button"
            >
              Forgot password? Send reset link
            </button>
          </form>

          <div className="admin-login-assurance">
            <span className="admin-assurance-dot" aria-hidden="true" />
            <span>Protected administrator access</span>
          </div>
        </div>

        {!isDedicatedAdminPortal && (
          <Link className="admin-back-link" href="/">
            <ArrowLeft aria-hidden="true" size={14} /> Back to Imperiial.tech
          </Link>
        )}
      </div>
      <p className="admin-login-footer">© {new Date().getFullYear()} Imperiial.tech · Authorized personnel only</p>
    </section>
  );
}
