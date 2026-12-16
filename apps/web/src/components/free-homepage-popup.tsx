"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Sparkles, X } from "lucide-react";
import { contactFormSchema, type ContactFormValues } from "@/lib/contact-schema";
import { siteConfig } from "@/config/site";
import { InquirySuccessScreen, type InquirySuccessDetails } from "@/components/inquiry-success-screen";

const contactEndpoint = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export type FreePreviewServiceOption = {
  id: string;
  name: string;
};

export function dispatchOpenPreviewModal(defaultService?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("imperiial:open-preview-modal", { detail: { service: defaultService ?? "" } }));
}

export function FreeHomepagePopup({ services = [] }: { services?: FreePreviewServiceOption[] }) {
  const pathname = usePathname();
  const [minimized, setMinimized] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedService, setSelectedService] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "error" | "unavailable">("idle");
  const [errors, setErrors] = useState<Partial<Record<keyof ContactFormValues, string>>>({});
  const [submitted, setSubmitted] = useState<InquirySuccessDetails | null>(null);

  const hideFloatingWidget =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/startup-hub/explore") ||
    pathname.startsWith("/startup-hub/portal");

  useEffect(() => {
    function handleOpenEvent(event: Event) {
      const custom = event as CustomEvent<{ service?: string }>;
      if (custom.detail?.service) setSelectedService(custom.detail.service);
      setSubmitted(null);
      setErrors({});
      setStatus("idle");
      setModalOpen(true);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setModalOpen(false);
    }
    window.addEventListener("imperiial:open-preview-modal", handleOpenEvent);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("imperiial:open-preview-modal", handleOpenEvent);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (hideFloatingWidget) return;
    const footer = document.querySelector(".site-footer");
    if (!footer || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setMinimized(true);
      },
      { threshold: 0.12 },
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, [hideFloatingWidget, pathname]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const values = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      service: String(formData.get("service") ?? ""),
      subject: String(formData.get("subject") ?? "") || "Free Homepage Preview Request",
      message: String(formData.get("message") ?? ""),
    };

    const parsed = contactFormSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof ContactFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && field in values && !nextErrors[field as keyof ContactFormValues]) {
          nextErrors[field as keyof ContactFormValues] = issue.message;
        }
      }
      setErrors(nextErrors);
      setStatus("idle");
      return;
    }

    setErrors({});
    if (!contactEndpoint) {
      setStatus("unavailable");
      return;
    }

    setStatus("submitting");
    try {
      const response = await fetch(`${contactEndpoint}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Contact-Form": "1" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) throw new Error("Failed");
      const json = (await response.json().catch(() => ({}))) as { data?: { id?: string } };
      const rawId = json.data?.id ?? "";
      const referenceId = rawId ? `INQ-${rawId.slice(0, 8).toUpperCase()}` : "INQ-RECEIVED";
      setSubmitted({
        referenceId,
        name: parsed.data.name,
        email: parsed.data.email,
        subject: parsed.data.subject,
        service: parsed.data.service || undefined,
        submittedAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      });
      setStatus("idle");
      form.reset();
    } catch {
      setStatus("error");
    }
  }

  return (
    <>
      {!hideFloatingWidget && !dismissed && (
        <div className={`ws-free-popup-wrap ${minimized ? "is-minimized" : ""}`}>
          <div className="ws-free-popup-card" role="dialog" aria-label="Free homepage preview offer">
            <div className="ws-free-popup-top">
              <strong>
                <Sparkles size={14} aria-hidden="true" /> Get your homepage designed free.
              </strong>
              <button
                type="button"
                className="ws-popup-close"
                aria-label="Minimize free homepage prompt"
                onClick={() => setMinimized(true)}
              >
                <X size={13} />
              </button>
            </div>
            <p>Built around your brand &amp; logo before you commit — zero templates.</p>
            <button
              type="button"
              className="ws-pill-primary is-full"
              onClick={() => {
                setSubmitted(null);
                setModalOpen(true);
              }}
            >
              <span>Get a free preview</span>
              <span className="ws-arrow-circle" aria-hidden="true">
                <ArrowUpRight size={14} />
              </span>
            </button>
          </div>

          <div className="ws-free-popup-pill">
            <button
              type="button"
              className="ws-free-popup-pill-btn"
              onClick={() => {
                setSubmitted(null);
                setModalOpen(true);
              }}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Free homepage</span>
            </button>
            <button
              type="button"
              className="ws-popup-close"
              aria-label="Dismiss free homepage pill"
              onClick={() => setDismissed(true)}
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-preview-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false);
          }}
        >
          <div className="ws-preview-modal">
            <div className="ws-modal-head">
              <div>
                <span className="ws-eyebrow-dark">
                  <Sparkles size={12} aria-hidden="true" /> Free Homepage Preview
                </span>
                {!submitted && (
                  <>
                    <h3 id="free-preview-modal-title">Tell us about your project</h3>
                    <p>Share a short brief and we craft an initial homepage concept for your brand.</p>
                  </>
                )}
              </div>
              <button
                type="button"
                className="ws-popup-close"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {submitted ? (
              <InquirySuccessScreen
                details={submitted}
                compact
                onReset={() => setSubmitted(null)}
                resetLabel="Send another brief"
                onClose={() => setModalOpen(false)}
              />
            ) : (
              <form className="ws-modal-form" onSubmit={handleSubmit} noValidate>
                <div className="ws-modal-two-col">
                  <label className="ws-modal-field">
                    <span>Your name *</span>
                    <input name="name" required maxLength={100} placeholder="Your name" />
                    {errors.name ? <small className="ws-field-err">{errors.name}</small> : null}
                  </label>
                  <label className="ws-modal-field">
                    <span>Email address *</span>
                    <input name="email" type="email" required maxLength={254} placeholder="you@company.com" />
                    {errors.email ? <small className="ws-field-err">{errors.email}</small> : null}
                  </label>
                </div>

                <div className="ws-modal-two-col">
                  <label className="ws-modal-field">
                    <span>Phone number (optional)</span>
                    <input name="phone" type="tel" maxLength={32} placeholder="+91 ..." />
                    {errors.phone ? <small className="ws-field-err">{errors.phone}</small> : null}
                  </label>
                  <label className="ws-modal-field">
                    <span>Service needed (optional)</span>
                    <select name="service" value={selectedService} onChange={(e) => setSelectedService(e.target.value)}>
                      <option value="">Select a service</option>
                      {services.map((service) => (
                        <option key={service.id} value={service.name}>{service.name}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="ws-modal-field">
                  <span>Subject *</span>
                  <input
                    name="subject"
                    required
                    maxLength={160}
                    defaultValue="Free Homepage Preview Request"
                    placeholder="What would you like to build?"
                  />
                  {errors.subject ? <small className="ws-field-err">{errors.subject}</small> : null}
                </label>

                <label className="ws-modal-field">
                  <span>About your business &amp; goals *</span>
                  <textarea
                    name="message"
                    rows={3}
                    required
                    maxLength={5000}
                    placeholder="Your company, target audience, and what your website or platform should achieve..."
                  />
                  {errors.message ? <small className="ws-field-err">{errors.message}</small> : null}
                </label>

                <button
                  type="submit"
                  className="ws-pill-primary is-full"
                  disabled={status === "submitting"}
                >
                  <span>{status === "submitting" ? "Sending brief…" : "Request free homepage preview"}</span>
                  <span className="ws-arrow-circle" aria-hidden="true">
                    <ArrowUpRight size={14} />
                  </span>
                </button>

                {status === "error" ? (
                  <p className="ws-field-err" role="alert">
                    Message could not be sent right now. Try again or email <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>.
                  </p>
                ) : null}
                {status === "unavailable" ? (
                  <p className="ws-field-err" role="status">
                    Contact service is not configured in this environment. Email <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> directly.
                  </p>
                ) : null}
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
