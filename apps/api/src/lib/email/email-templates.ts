import type { EmailTemplateKey } from "./email-events";

export type EmailTemplateDefinition = {
  key: EmailTemplateKey;
  enabled: boolean;
  subject: string;
  preheader: string;
  eyebrow: string;
  heading: string;
  bodyParagraphs: readonly string[];
  ctaLabel: string;
  detailLabels: ReadonlyArray<{ label: string; variable: string }>;
};

export type EmailTemplateOverride = {
  enabled?: boolean | undefined;
  subject?: string | undefined;
  preheader?: string | undefined;
  heading?: string | undefined;
  bodyText?: string | undefined;
  ctaLabel?: string | undefined;
  updatedAt?: string | undefined;
};

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateKey, EmailTemplateDefinition> = {
  welcome: {
    key: "welcome",
    enabled: true,
    subject: "Welcome to Imperiial Startup Hub, {{ownerName}}",
    preheader: "Your verified founder account is ready.",
    eyebrow: "STARTUP OWNER PORTAL",
    heading: "Welcome to Imperiial Startup Hub",
    bodyParagraphs: [
      "Hi {{ownerName}}, your founder email is verified and your Startup Owner Portal workspace is ready.",
      "You can now submit your startup dossier, upload brand assets, request an available plot in Startup City, and preview your building.",
    ],
    ctaLabel: "Open Owner Portal",
    detailLabels: [
      { label: "Account", variable: "ownerName" },
      { label: "Support", variable: "supportEmail" },
    ],
  },
  password_reset: {
    key: "password_reset",
    enabled: true,
    subject: "Password reset requested for your Imperiial.tech account",
    preheader: "Follow Firebase instructions if you requested a reset.",
    eyebrow: "ACCOUNT SECURITY",
    heading: "Password Reset Requested",
    bodyParagraphs: [
      "Hi {{ownerName}}, a password reset link was requested for your Imperiial.tech account through Firebase Authentication.",
      "If you did not request this reset, you can safely ignore the email and contact {{supportEmail}}.",
    ],
    ctaLabel: "Return to Portal",
    detailLabels: [{ label: "Support", variable: "supportEmail" }],
  },
  security_alert: {
    key: "security_alert",
    enabled: true,
    subject: "Security notice: {{securityAction}}",
    preheader: "Important account activity on Imperiial.tech.",
    eyebrow: "SECURITY ALERT",
    heading: "Account Activity Notice",
    bodyParagraphs: [
      "Hi {{ownerName}}, we recorded the following security event on your Imperiial.tech account: {{securityAction}}.",
      "If you recognize this activity, no action is needed. Otherwise, reset your password immediately or contact {{supportEmail}}.",
    ],
    ctaLabel: "Review Account",
    detailLabels: [
      { label: "Activity", variable: "securityAction" },
      { label: "Time (UTC)", variable: "timestampUtc" },
    ],
  },
  startup_application_received: {
    key: "startup_application_received",
    enabled: true,
    subject: "Startup application received — {{startupName}}",
    preheader: "Your application is queued for review.",
    eyebrow: "APPLICATION RECEIVED",
    heading: "We received {{startupName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, thank you for submitting {{startupName}} to Imperiial Startup Hub.",
      "Our moderation team will review your company profile and requested city placement before publication.",
    ],
    ctaLabel: "Track Application Status",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Status", variable: "applicationStatus" },
    ],
  },
  startup_under_review: {
    key: "startup_under_review",
    enabled: true,
    subject: "Profile update queued for review — {{startupName}}",
    preheader: "Your updated startup profile is awaiting re-review.",
    eyebrow: "MODERATION QUEUE",
    heading: "Update submitted for {{startupName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, your recent changes to {{startupName}} have been saved and moved into review ({{applicationStatus}}).",
      "Your public listing remains paused until an administrator approves the updated dossier.",
    ],
    ctaLabel: "View Status in Portal",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Status", variable: "applicationStatus" },
    ],
  },
  startup_info_requested: {
    key: "startup_info_requested",
    enabled: true,
    subject: "Action needed: Additional information requested for {{startupName}}",
    preheader: "Administrators requested updates to continue reviewing your startup.",
    eyebrow: "REVIEW FEEDBACK",
    heading: "More details requested for {{startupName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, our review team requested additional information before finalizing {{startupName}}.",
      "Reviewer notes: {{reviewNotes}}",
    ],
    ctaLabel: "Update Startup Profile",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Status", variable: "applicationStatus" },
    ],
  },
  startup_approved: {
    key: "startup_approved",
    enabled: true,
    subject: "Approved: {{startupName}} is approved for Startup Hub",
    preheader: "Your startup application passed review.",
    eyebrow: "APPLICATION APPROVED",
    heading: "{{startupName}} is approved",
    bodyParagraphs: [
      "Hi {{ownerName}}, congratulations! Your startup application for {{startupName}} has been approved.",
      "Once a plot and building template are assigned, you can customize and preview your 3D building directly in the Owner Portal.",
    ],
    ctaLabel: "Open Owner Portal",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Status", variable: "applicationStatus" },
    ],
  },
  startup_rejected: {
    key: "startup_rejected",
    enabled: true,
    subject: "Application decision for {{startupName}}",
    preheader: "Update on your Imperiial Startup Hub application.",
    eyebrow: "APPLICATION DECISION",
    heading: "Update regarding {{startupName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, after reviewing {{startupName}}, our team could not approve the application at this stage.",
      "Administrator feedback: {{reviewNotes}}",
    ],
    ctaLabel: "View Feedback in Portal",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Status", variable: "applicationStatus" },
    ],
  },
  startup_published: {
    key: "startup_published",
    enabled: true,
    subject: "Live in Startup City: {{startupName}} is now published",
    preheader: "Your startup profile is publicly visible.",
    eyebrow: "PUBLICATION LIVE",
    heading: "{{startupName}} is now public",
    bodyParagraphs: [
      "Hi {{ownerName}}, your company profile for {{startupName}} has been published to the Imperiial Startup Hub directory.",
      "Visitors can now discover your company across districts and inspect your profile.",
    ],
    ctaLabel: "View Live Profile",
    detailLabels: [{ label: "Startup", variable: "startupName" }],
  },
  startup_status_changed: {
    key: "startup_status_changed",
    enabled: true,
    subject: "Status update for {{startupName}}: {{applicationStatus}}",
    preheader: "Your startup status in Imperiial Startup Hub changed.",
    eyebrow: "GOVERNANCE NOTICE",
    heading: "Status updated for {{startupName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, an administrator updated the operational status of {{startupName}} to {{applicationStatus}}.",
      "Visit your Owner Portal for full details or reply to {{supportEmail}} with questions.",
    ],
    ctaLabel: "Open Owner Portal",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "New Status", variable: "applicationStatus" },
    ],
  },
  plot_requested: {
    key: "plot_requested",
    enabled: true,
    subject: "Plot request submitted — Plot {{plotNumber}} ({{startupName}})",
    preheader: "Your city plot request is pending City Manager review.",
    eyebrow: "PLOT REQUEST",
    heading: "Plot {{plotNumber}} requested",
    bodyParagraphs: [
      "Hi {{ownerName}}, your request for Plot {{plotNumber}} in {{districtName}} has been submitted on behalf of {{startupName}}.",
      "A City Manager will review the plot allocation shortly.",
    ],
    ctaLabel: "Track Plot Request",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Plot", variable: "plotNumber" },
      { label: "District", variable: "districtName" },
    ],
  },
  plot_assigned: {
    key: "plot_assigned",
    enabled: true,
    subject: "City plot assigned — Plot {{plotNumber}} in {{districtName}}",
    preheader: "Your startup now has an allocated building in Startup City.",
    eyebrow: "CITY ALLOCATION",
    heading: "Plot {{plotNumber}} assigned to {{startupName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, a City Manager assigned Plot {{plotNumber}} in {{districtName}} with the {{buildingName}} template to {{startupName}}.",
      "Sign in to Step 5 of the Owner Portal to customize your building nameboard and accent color.",
    ],
    ctaLabel: "Customize Your Building",
    detailLabels: [
      { label: "Plot", variable: "plotNumber" },
      { label: "District", variable: "districtName" },
      { label: "Building", variable: "buildingName" },
    ],
  },
  plot_released: {
    key: "plot_released",
    enabled: true,
    subject: "Plot allocation changed — Plot {{plotNumber}} released",
    preheader: "Update to your city plot allocation.",
    eyebrow: "CITY ALLOCATION UPDATE",
    heading: "Plot {{plotNumber}} was released",
    bodyParagraphs: [
      "Hi {{ownerName}}, Plot {{plotNumber}} associated with {{startupName}} has been released by city administration.",
      "Notes: {{reviewNotes}}",
    ],
    ctaLabel: "Open Owner Portal",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Plot", variable: "plotNumber" },
    ],
  },
  building_submitted: {
    key: "building_submitted",
    enabled: true,
    subject: "Building customization submitted — {{startupName}}",
    preheader: "Your 3D building edits are queued for review.",
    eyebrow: "BUILDING REVIEW QUEUE",
    heading: "Building customization staged",
    bodyParagraphs: [
      "Hi {{ownerName}}, your updated nameboard ({{buildingName}}) and appearance settings for {{startupName}} have been saved.",
      "An administrator will verify the changes before updating the public 3D city.",
    ],
    ctaLabel: "View Preview in Portal",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Nameboard", variable: "buildingName" },
    ],
  },
  building_approved: {
    key: "building_approved",
    enabled: true,
    subject: "Building approved & live in 3D city — {{startupName}}",
    preheader: "Your customized building is now published.",
    eyebrow: "BUILDING PUBLISHED",
    heading: "{{buildingName}} is live in Startup City",
    bodyParagraphs: [
      "Hi {{ownerName}}, your building customization for {{startupName}} ({{buildingName}}) has been approved and published.",
      "Explore Startup City to inspect your live building placement.",
    ],
    ctaLabel: "Explore 3D City",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Nameboard", variable: "buildingName" },
    ],
  },
  building_rejected: {
    key: "building_rejected",
    enabled: true,
    subject: "Building customization requires changes — {{startupName}}",
    preheader: "Review feedback on your building signage customization.",
    eyebrow: "BUILDING FEEDBACK",
    heading: "Changes needed for {{buildingName}}",
    bodyParagraphs: [
      "Hi {{ownerName}}, your pending building customization for {{startupName}} could not be published as submitted.",
      "Reviewer notes: {{reviewNotes}}",
    ],
    ctaLabel: "Adjust Building Settings",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Nameboard", variable: "buildingName" },
    ],
  },
  contact_confirmation: {
    key: "contact_confirmation",
    enabled: true,
    subject: "We received your inquiry ({{submissionReference}}) — Imperiial.tech",
    preheader: "Confirmation of your message to Imperiial.tech.",
    eyebrow: "INQUIRY CONFIRMATION",
    heading: "Thank you for contacting Imperiial.tech",
    bodyParagraphs: [
      "Hi {{ownerName}}, we have received your inquiry regarding \"{{subject}}\".",
      "Keep reference {{submissionReference}} for follow-up. Our team reviews incoming requests and replies directly via {{supportEmail}}.",
    ],
    ctaLabel: "Visit Imperiial.tech",
    detailLabels: [
      { label: "Reference", variable: "submissionReference" },
      { label: "Subject", variable: "subject" },
    ],
  },
  admin_new_owner: {
    key: "admin_new_owner",
    enabled: true,
    subject: "[Admin] New verified Startup Owner registered: {{ownerName}}",
    preheader: "A new verified founder account registered in the portal.",
    eyebrow: "ADMIN NOTIFICATION",
    heading: "New Startup Owner Registered",
    bodyParagraphs: [
      "A verified founder account ({{ownerName}}, {{ownerEmail}}) completed registration in the Startup Owner Portal.",
      "Review owner activity inside the Unified Admin Control Center.",
    ],
    ctaLabel: "Open Startup Owners",
    detailLabels: [
      { label: "Owner", variable: "ownerName" },
      { label: "Email", variable: "ownerEmail" },
    ],
  },
  admin_new_application: {
    key: "admin_new_application",
    enabled: true,
    subject: "[Admin] Startup application requires review: {{startupName}}",
    preheader: "{{startupName}} is waiting in the moderation queue.",
    eyebrow: "ADMIN MODERATION ALERT",
    heading: "Review needed for {{startupName}}",
    bodyParagraphs: [
      "{{startupName}} is currently in status {{applicationStatus}} and awaits administrator moderation.",
      "Open Startup Applications in the Control Center to review, verify, or allocate a plot.",
    ],
    ctaLabel: "Review Application",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Status", variable: "applicationStatus" },
    ],
  },
  admin_building_submitted: {
    key: "admin_building_submitted",
    enabled: true,
    subject: "[Admin] Building customization pending review: {{startupName}}",
    preheader: "A startup submitted building signage changes.",
    eyebrow: "CITY GOVERNANCE ALERT",
    heading: "Building review requested for {{startupName}}",
    bodyParagraphs: [
      "The owner of {{startupName}} staged building customization ({{buildingName}}) for approval.",
      "Review and approve or reject the changes in Startup Management.",
    ],
    ctaLabel: "Review Building",
    detailLabels: [
      { label: "Startup", variable: "startupName" },
      { label: "Nameboard", variable: "buildingName" },
    ],
  },
  admin_contact_inquiry: {
    key: "admin_contact_inquiry",
    enabled: true,
    subject: "[Inquiry] {{submissionReference}}: {{subject}}",
    preheader: "New inquiry from {{ownerName}} ({{ownerEmail}}).",
    eyebrow: "CONTACT INQUIRY",
    heading: "New inquiry from {{ownerName}}",
    bodyParagraphs: [
      "{{ownerName}} ({{ownerEmail}}) submitted a contact inquiry titled \"{{subject}}\" (Ref: {{submissionReference}}).",
      "Message details: {{reason}}",
      "Reply directly to this email or open the Admin Control Center to manage inquiry status.",
    ],
    ctaLabel: "View Inquiry",
    detailLabels: [
      { label: "Sender", variable: "ownerName" },
      { label: "Sender Email", variable: "ownerEmail" },
      { label: "Reference", variable: "submissionReference" },
      { label: "Subject", variable: "subject" },
    ],
  },
  admin_system_alert: {
    key: "admin_system_alert",
    enabled: true,
    subject: "[Admin Alert] {{securityAction}}",
    preheader: "Operational notification from Imperiial Control Center.",
    eyebrow: "SYSTEM NOTICE",
    heading: "Operational Alert",
    bodyParagraphs: [
      "Event: {{securityAction}}",
      "Timestamp: {{timestampUtc}}. Open the Admin Control Center to verify platform configuration.",
    ],
    ctaLabel: "Open Control Center",
    detailLabels: [
      { label: "Event", variable: "securityAction" },
      { label: "Time (UTC)", variable: "timestampUtc" },
    ],
  },
};

export function applyTemplateOverride(
  base: EmailTemplateDefinition,
  override?: EmailTemplateOverride,
): EmailTemplateDefinition {
  if (!override) return base;
  const paragraphs = override.bodyText?.trim()
    ? override.bodyText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    : base.bodyParagraphs;

  return {
    ...base,
    enabled: override.enabled ?? base.enabled,
    subject: override.subject?.trim() || base.subject,
    preheader: override.preheader?.trim() || base.preheader,
    heading: override.heading?.trim() || base.heading,
    bodyParagraphs: paragraphs.length ? paragraphs : base.bodyParagraphs,
    ctaLabel: override.ctaLabel?.trim() || base.ctaLabel,
  };
}
