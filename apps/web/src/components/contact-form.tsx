"use client";

import { useState, type FormEvent } from "react";
import { contactFormSchema, type ContactFormValues } from "@/lib/contact-schema";
import { siteConfig } from "@/config/site";
import { InquirySuccessScreen, type InquirySuccessDetails } from "@/components/inquiry-success-screen";

type FieldErrors = Partial<Record<keyof ContactFormValues, string>>;
type FormStatus = "idle" | "submitting" | "success" | "error" | "unavailable";

export type ContactServiceOption = {
  id: string;
  name: string;
};

const contactEndpoint = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export function ContactForm({ services = [] }: { services?: ContactServiceOption[] }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<FormStatus>("idle");
  const [submitted, setSubmitted] = useState<InquirySuccessDetails | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const values = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      service: String(formData.get("service") ?? ""),
      subject: String(formData.get("subject") ?? ""),
      message: String(formData.get("message") ?? ""),
    };
    const parsed = contactFormSchema.safeParse(values);

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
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

      if (!response.ok) {
        throw new Error("The contact service returned an error.");
      }

      const json = (await response.json().catch(() => ({}))) as { data?: { id?: string } };
      const rawId = json.data?.id ?? "";
      setSubmitted({
        referenceId: rawId ? `INQ-${rawId.slice(0, 8).toUpperCase()}` : "INQ-RECEIVED",
        name: parsed.data.name,
        email: parsed.data.email,
        subject: parsed.data.subject,
        service: parsed.data.service || undefined,
        submittedAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      });
      setStatus("success");
      form.reset();
    } catch {
      setStatus("error");
    }
  }

  function errorFor(field: keyof ContactFormValues) {
    return errors[field] ? `${field}-error` : undefined;
  }

  if (status === "success" && submitted) {
    return (
      <InquirySuccessScreen
        details={submitted}
        onReset={() => {
          setSubmitted(null);
          setStatus("idle");
        }}
      />
    );
  }

  return (
    <form
      aria-busy={status === "submitting"}
      className="contact-form"
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="contact-form-row">
        <div className="form-field">
          <label htmlFor="name">Your name *</label>
          <input
            aria-describedby={errorFor("name")}
            aria-invalid={Boolean(errors.name)}
            autoComplete="name"
            id="name"
            maxLength={100}
            name="name"
            placeholder="Name"
            required
          />
          {errors.name ? <p className="field-error" id="name-error">{errors.name}</p> : null}
        </div>

        <div className="form-field">
          <label htmlFor="email">Email address *</label>
          <input
            aria-describedby={errorFor("email")}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            id="email"
            maxLength={254}
            name="email"
            placeholder="you@example.com"
            required
            type="email"
          />
          {errors.email ? <p className="field-error" id="email-error">{errors.email}</p> : null}
        </div>
      </div>

      <div className="contact-form-row">
        <div className="form-field">
          <label htmlFor="phone">Phone number <span className="field-optional">(optional)</span></label>
          <input
            aria-describedby={errorFor("phone")}
            aria-invalid={Boolean(errors.phone)}
            autoComplete="tel"
            id="phone"
            maxLength={32}
            name="phone"
            placeholder="+91 98765 43210"
            type="tel"
          />
          {errors.phone ? <p className="field-error" id="phone-error">{errors.phone}</p> : null}
        </div>

        <div className="form-field">
          <label htmlFor="service">Service needed <span className="field-optional">(optional)</span></label>
          <select
            aria-describedby={errorFor("service")}
            aria-invalid={Boolean(errors.service)}
            defaultValue=""
            id="service"
            name="service"
          >
            <option value="">Select a service (optional)</option>
            {services.map((service) => (
              <option key={service.id} value={service.name}>
                {service.name}
              </option>
            ))}
          </select>
          {errors.service ? <p className="field-error" id="service-error">{errors.service}</p> : null}
        </div>
      </div>

      <div className="form-field">
        <label htmlFor="subject">Subject *</label>
        <input
          aria-describedby={errorFor("subject")}
          aria-invalid={Boolean(errors.subject)}
          id="subject"
          maxLength={160}
          name="subject"
          placeholder="What would you like to discuss?"
          required
        />
        {errors.subject ? <p className="field-error" id="subject-error">{errors.subject}</p> : null}
      </div>

      <div className="form-field">
        <label htmlFor="message">Message *</label>
        <textarea
          aria-describedby={errorFor("message")}
          aria-invalid={Boolean(errors.message)}
          id="message"
          maxLength={5000}
          name="message"
          placeholder="A few details about your idea, goals or questions…"
          required
          rows={4}
        />
        {errors.message ? <p className="field-error" id="message-error">{errors.message}</p> : null}
      </div>

      <button className="action-link action-link-primary form-submit" disabled={status === "submitting"} type="submit">
        {status === "submitting" ? "Sending…" : "Send message"}
        <span aria-hidden="true">↗</span>
      </button>

      <div aria-live="polite" className="form-status" role={status === "error" ? "alert" : "status"}>
        {status === "success" ? <p className="status-success">Thanks — your message was accepted by the contact service.</p> : null}
        {status === "error" ? (
          <p className="status-error">
            The message could not be sent. Please try again or email <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>.
          </p>
        ) : null}
        {status === "unavailable" ? (
          <p>
            This form is not connected to a submission service yet. Your message has not been sent. Please contact us at <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>.
          </p>
        ) : null}
        {status === "submitting" ? <p>Sending your message…</p> : null}
      </div>
    </form>
  );
}
