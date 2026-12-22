"use client";

import { ArrowUpRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { InquirySuccessScreen, type InquirySuccessDetails } from "@/components/inquiry-success-screen";
import { siteConfig } from "@/config/site";
import {
  ACADEMIC_YEARS,
  INTERNSHIP_TRACKS,
  programApplicationSchema,
  type ProgramApplicationValues,
  type ProgramSlug,
} from "@/lib/programs";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export function ProgramApplicationForm({
  slug,
  programTitle,
}: {
  slug: ProgramSlug;
  programTitle: string;
}) {
  const isInternship = slug === "internship";
  const [status, setStatus] = useState<"idle" | "submitting" | "error" | "closed" | "unavailable">("idle");
  const [errors, setErrors] = useState<Partial<Record<keyof ProgramApplicationValues, string>>>({});
  const [submitted, setSubmitted] = useState<InquirySuccessDetails | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const values = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      universityName: String(formData.get("universityName") ?? ""),
      course: String(formData.get("course") ?? ""),
      linkedinUrl: String(formData.get("linkedinUrl") ?? ""),
      githubUrl: String(formData.get("githubUrl") ?? ""),
      workExperience: String(formData.get("workExperience") ?? ""),
      trackOrYear: String(formData.get("trackOrYear") ?? ""),
      durationOrClubs: String(formData.get("durationOrClubs") ?? ""),
      motivation: String(formData.get("motivation") ?? ""),
    };

    const parsed = programApplicationSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof ProgramApplicationValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ProgramApplicationValues | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      setStatus("error");
      setErrorMessage("Please check the highlighted fields below.");
      return;
    }

    if (!apiBase) {
      setStatus("unavailable");
      return;
    }

    setErrors({});
    setErrorMessage("");
    setStatus("submitting");

    try {
      const response = await fetch(`${apiBase}/programs/${encodeURIComponent(slug)}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Program-Form": "1",
        },
        body: JSON.stringify(parsed.data),
      });

      const json = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        data?: { id?: string; referenceId?: string };
        error?: { code?: string; message?: string };
      };

      if (!response.ok) {
        if (json.error?.code === "PROGRAM_CLOSED") {
          setStatus("closed");
          setErrorMessage(json.error.message ?? "Applications for this program are currently closed.");
          return;
        }
        setStatus("error");
        setErrorMessage(json.error?.message ?? "We could not submit your application right now.");
        return;
      }

      setSubmitted({
        referenceId: json.data?.referenceId || "PRG-RECEIVED",
        name: parsed.data.name,
        email: parsed.data.email,
        subject: `${programTitle} Application`,
        service: parsed.data.trackOrYear,
        submittedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
      form.reset();
      setStatus("idle");
    } catch {
      setStatus("error");
      setErrorMessage("Network error while sending your application. Please try again.");
    }
  }

  if (submitted) {
    return (
      <InquirySuccessScreen
        details={submitted}
        resetLabel="Submit another application"
        onReset={() => {
          setSubmitted(null);
          setStatus("idle");
        }}
      />
    );
  }

  return (
    <form className="contact-form-panel program-form-panel" onSubmit={handleSubmit} noValidate>
      <div className="contact-form-header">
        <h2>Apply for {programTitle}</h2>
        <p>Fields marked with * are required. LinkedIn, GitHub, and previous work experience are optional.</p>
      </div>

      <div className="contact-two-col">
        <label className="contact-field">
          <span>Full Name *</span>
          <input name="name" required maxLength={120} placeholder="Your full name" />
          {errors.name ? <small className="field-error">{errors.name}</small> : null}
        </label>
        <label className="contact-field">
          <span>Email Address *</span>
          <input name="email" type="email" required maxLength={254} placeholder="you@university.edu" />
          {errors.email ? <small className="field-error">{errors.email}</small> : null}
        </label>
      </div>

      <div className="contact-two-col">
        <label className="contact-field">
          <span>Phone Number *</span>
          <input name="phone" type="tel" required maxLength={32} placeholder="+91 98765 43210" />
          {errors.phone ? <small className="field-error">{errors.phone}</small> : null}
        </label>
        <label className="contact-field">
          <span>University / College Name *</span>
          <input name="universityName" required maxLength={180} placeholder="e.g. Delhi Technological University" />
          {errors.universityName ? <small className="field-error">{errors.universityName}</small> : null}
        </label>
      </div>

      <div className="contact-two-col">
        <label className="contact-field">
          <span>Course / Degree *</span>
          <input name="course" required maxLength={160} placeholder="e.g. B.Tech CSE, BCA, MCA, MBA" />
          {errors.course ? <small className="field-error">{errors.course}</small> : null}
        </label>

        {isInternship ? (
          <label className="contact-field">
            <span>Preferred Role / Track *</span>
            <select name="trackOrYear" required defaultValue={INTERNSHIP_TRACKS[0]}>
              {INTERNSHIP_TRACKS.map((track) => (
                <option value={track} key={track}>
                  {track}
                </option>
              ))}
            </select>
            {errors.trackOrYear ? <small className="field-error">{errors.trackOrYear}</small> : null}
          </label>
        ) : (
          <label className="contact-field">
            <span>Current Academic Year *</span>
            <select name="trackOrYear" required defaultValue={ACADEMIC_YEARS[1]}>
              {ACADEMIC_YEARS.map((year) => (
                <option value={year} key={year}>
                  {year}
                </option>
              ))}
            </select>
            {errors.trackOrYear ? <small className="field-error">{errors.trackOrYear}</small> : null}
          </label>
        )}
      </div>

      <div className="contact-two-col">
        <label className="contact-field">
          <span>LinkedIn Link (optional)</span>
          <input name="linkedinUrl" type="url" maxLength={300} placeholder="https://linkedin.com/in/your-profile" />
          {errors.linkedinUrl ? <small className="field-error">{errors.linkedinUrl}</small> : null}
        </label>
        <label className="contact-field">
          <span>GitHub Link (optional)</span>
          <input name="githubUrl" type="url" maxLength={300} placeholder="https://github.com/your-username" />
          {errors.githubUrl ? <small className="field-error">{errors.githubUrl}</small> : null}
        </label>
      </div>

      <label className="contact-field">
        <span>{isInternship ? "Availability & Preferred Duration (optional)" : "Campus Clubs / Leadership Roles (optional)"}</span>
        <input
          name="durationOrClubs"
          maxLength={300}
          placeholder={
            isInternship
              ? "e.g. 12 weeks starting next month, 25 hrs/week"
              : "e.g. GDSC Lead, E-Cell Coordinator, Coding Club"
          }
        />
        {errors.durationOrClubs ? <small className="field-error">{errors.durationOrClubs}</small> : null}
      </label>

      <label className="contact-field">
        <span>Previous Work Experience (optional)</span>
        <textarea
          name="workExperience"
          rows={3}
          maxLength={3000}
          placeholder="Any prior internships, freelance work, hackathons, or campus initiatives..."
        />
        {errors.workExperience ? <small className="field-error">{errors.workExperience}</small> : null}
      </label>

      <label className="contact-field">
        <span>
          {isInternship
            ? "Why do you want to intern at Imperiial & notable projects *"
            : "How will you represent Imperiial.tech on your campus *"}
        </span>
        <textarea
          name="motivation"
          rows={4}
          required
          maxLength={5000}
          placeholder={
            isInternship
              ? "Share links or details of what you have built and what you hope to learn..."
              : "Tell us about your campus network, event ideas, or student communities you work with..."
          }
        />
        {errors.motivation ? <small className="field-error">{errors.motivation}</small> : null}
      </label>

      <button type="submit" className="ws-pill-primary is-full program-submit-btn" disabled={status === "submitting"}>
        <span>{status === "submitting" ? "Submitting Application…" : `Submit ${programTitle} Application`}</span>
        <span className="ws-arrow-circle" aria-hidden="true">
          <ArrowUpRight size={15} />
        </span>
      </button>

      {(status === "error" || status === "closed") && errorMessage ? (
        <p className="field-error" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {status === "unavailable" ? (
        <p className="field-error" role="status">
          Application service is not configured right now. Email{" "}
          <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a> directly.
        </p>
      ) : null}
    </form>
  );
}
