"use client";

import { ArrowDownRight, ArrowRight, CheckCircle2, ClipboardCheck, ShieldAlert, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ProgramApplicationForm } from "@/components/program-application-form";
import type { ProgramPublicResponse, ProgramSlug } from "@/lib/programs";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export function ProgramPageView({
  slug,
  initialData,
}: {
  slug: ProgramSlug;
  initialData: ProgramPublicResponse | null;
}) {
  const [program, setProgram] = useState<ProgramPublicResponse | null>(initialData);
  const [loading, setLoading] = useState(!initialData && Boolean(apiBase));

  useEffect(() => {
    if (!apiBase) return;
    let active = true;
    async function syncLive() {
      try {
        const res = await fetch(`${apiBase}/public/programs/${encodeURIComponent(slug)}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { success?: boolean; data?: ProgramPublicResponse };
        if (active && json.success && json.data) {
          setProgram(json.data);
        }
      } catch {
        // Keep initial SSR data
      } finally {
        if (active) setLoading(false);
      }
    }
    void syncLive();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading && !program) {
    return (
      <section className="section page-hero-band">
        <div className="container">
          <p className="program-loading-note">Loading program details…</p>
        </div>
      </section>
    );
  }

  if (!program || !program.enabled) {
    const title = program?.title ?? (slug === "campus-ambassador" ? "Campus Ambassador Program" : "Internship Program");
    return (
      <section className="section page-hero-band">
        <div className="container">
          <div className="program-closed-card" role="status">
            <ShieldAlert size={28} />
            <span className="section-kicker">APPLICATIONS PAUSED</span>
            <h1>{title} is currently closed</h1>
            <p>
              Our team regularly opens new cohorts. You can check back soon or reach out to us via the Contact page for future openings.
            </p>
            <div className="program-closed-actions">
              <Link href="/" className="ws-pill-primary">
                <span>Back to Homepage</span>
                <span className="ws-arrow-circle" aria-hidden="true">
                  <ArrowRight size={14} />
                </span>
              </Link>
              <Link href="/contact" className="program-btn-outline">
                <span>Contact Us</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="section page-hero-band program-hero">
        <div className="container">
          <div className="program-hero-inner">
            <span className="section-kicker program-kicker">{program.badge}</span>
            <h1>{program.title}</h1>
            <p className="program-lead">{program.summary}</p>
            <p className="program-description">{program.description}</p>
            <div className="program-hero-cta">
              <a href="#apply" className="ws-pill-primary program-hero-btn">
                <span>Apply Now</span>
                <span className="ws-arrow-circle" aria-hidden="true">
                  <ArrowDownRight size={15} />
                </span>
              </a>
              <Link href="/services" className="program-btn-outline">
                <span>Explore Imperiial Services</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section program-details-band">
        <div className="container">
          <div className="program-criteria-grid">
            <article className="program-criteria-card">
              <div className="program-criteria-head">
                <CheckCircle2 size={20} />
                <h2>Eligibility Criteria</h2>
              </div>
              <ul>
                {program.eligibility.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>

            <article className="program-criteria-card">
              <div className="program-criteria-head">
                <ClipboardCheck size={20} />
                <h2>Requirements &amp; Expectations</h2>
              </div>
              <ul>
                {program.requirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          </div>

          {program.highlights.length > 0 && (
            <div className="program-highlights-strip">
              <div className="program-highlights-title">
                <Sparkles size={17} />
                <h3>What you gain</h3>
              </div>
              <div className="program-highlights-grid">
                {program.highlights.map((perk) => (
                  <div className="program-perk-chip" key={perk}>
                    {perk}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="apply" className="section program-form-band">
        <div className="container">
          <div className="program-form-shell">
            <ProgramApplicationForm slug={slug} programTitle={program.title} />
          </div>
        </div>
      </section>
    </>
  );
}
