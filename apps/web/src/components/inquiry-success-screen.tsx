"use client";

import { ArrowRight, CheckCircle2, Clock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { siteConfig } from "@/config/site";

export type InquirySuccessDetails = {
  referenceId: string;
  name: string;
  email: string;
  subject: string;
  service?: string | undefined;
  submittedAt: string;
};

export function InquirySuccessScreen({
  details,
  compact = false,
  onReset,
  resetLabel = "Send another message",
  onClose,
}: {
  details: InquirySuccessDetails;
  compact?: boolean;
  onReset?: () => void;
  resetLabel?: string;
  onClose?: () => void;
}) {
  return (
    <div
      className={compact ? "inq-success-card is-compact" : "inq-success-card"}
      role="status"
      aria-live="polite"
    >
      <div className="inq-success-crest" aria-hidden="true">
        <span className="inq-success-ring" />
        <CheckCircle2 size={compact ? 30 : 36} />
      </div>

      <div className="inq-success-header">
        <span className="inq-ref-pill">
          <ShieldCheck size={13} /> Reference {details.referenceId}
        </span>
        <h2>Message sent successfully.</h2>
        <p>
          Thanks, <strong>{details.name}</strong>. Your inquiry has been securely saved in the Imperiial Control Center and queued for our engineering team.
        </p>
      </div>

      <div className="inq-summary-grid">
        <div>
          <span>Reply email</span>
          <strong>{details.email}</strong>
        </div>
        <div>
          <span>Subject</span>
          <strong>{details.subject}</strong>
        </div>
        {details.service ? (
          <div>
            <span>Selected service</span>
            <strong>{details.service}</strong>
          </div>
        ) : null}
        <div>
          <span>Received</span>
          <strong>{details.submittedAt}</strong>
        </div>
      </div>

      <div className="inq-next-steps">
        <p className="inq-next-title">
          <Clock size={14} /> What happens next
        </p>
        <ol>
          <li>Your brief is logged in our team queue under <strong>{details.referenceId}</strong>.</li>
          <li>When transactional email is enabled, a confirmation copy goes to <strong>{details.email}</strong>.</li>
          <li>An engineer reviews your scope and replies directly with clear next steps.</li>
        </ol>
      </div>

      <div className="inq-success-actions">
        {onReset ? (
          <button type="button" className="ws-pill-primary" onClick={onReset}>
            <RefreshCw size={14} />
            <span>{resetLabel}</span>
          </button>
        ) : null}
        {onClose ? (
          <button type="button" className="ws-pill-outline-dark" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <Link href="/" className="ws-pill-outline-dark">
              Back to Home <ArrowRight size={14} />
            </Link>
            <Link href="/services" className="ws-pill-outline-dark">
              Explore Services
            </Link>
          </>
        )}
        <a href={`mailto:${siteConfig.email}`} className="inq-mail-link">
          <Mail size={14} /> {siteConfig.email}
        </a>
      </div>
    </div>
  );
}
