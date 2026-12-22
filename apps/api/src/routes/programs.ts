import { and, count, desc, eq, gt, ilike, type SQL } from "drizzle-orm";
import type { AdminPermissionKey } from "@imperiial/types";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { contactSubmissions, websiteSettings, type Database } from "@imperiial/database";
import type { ApiEnv } from "../env";
import { auditAdminRequest, getDatabase, requireAdmin, requirePermission } from "../lib/admin-access";
import { dispatchEmailBackground, getEmailSettings, sendTransactionalEmail } from "../lib/email/email-service";
import { escapeHtml, validateEmailAddress } from "../lib/email/email-validation";
import { isRequestOriginAllowed, jsonError, parseJsonBody } from "../lib/http";

export const PROGRAM_SLUGS = ["campus-ambassador", "internship"] as const;
export type ProgramSlug = (typeof PROGRAM_SLUGS)[number];

export const PROGRAM_REVIEW_STATUSES = ["PENDING", "DISCUSSION", "ACCEPTED", "REJECTED"] as const;
export type ProgramReviewStatus = (typeof PROGRAM_REVIEW_STATUSES)[number];

export type ProgramConfig = {
  slug: ProgramSlug;
  enabled: boolean;
  title: string;
  badge: string;
  ctaLabel: string;
  summary: string;
  description: string;
  eligibility: string[];
  requirements: string[];
  highlights: string[];
  updatedAt: string;
};

export type ProgramApplicationRecord = {
  id: string;
  referenceId: string;
  programSlug: ProgramSlug;
  programTitle: string;
  name: string;
  email: string;
  phone: string;
  universityName: string;
  course: string;
  linkedinUrl: string;
  githubUrl: string;
  workExperience: string;
  trackOrYear: string;
  durationOrClubs: string;
  motivation: string;
  reviewStatus: ProgramReviewStatus;
  adminReplyNote: string;
  isRead: boolean;
  reviewedAt: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

const PROGRAM_CONFIG_SETTING_KEY = "programs.config";

const DEFAULT_PROGRAMS: Record<ProgramSlug, ProgramConfig> = {
  "campus-ambassador": {
    slug: "campus-ambassador",
    enabled: true,
    title: "Campus Ambassador Program",
    badge: "CAMPUS LEADERSHIP",
    ctaLabel: "Campus Ambassador",
    summary: "Represent Imperiial.tech on your campus — host tech circles, connect student builders with Startup Hub, and lead real product launches.",
    description:
      "The Imperiial Campus Ambassador Program partners with proactive student leaders across colleges and universities to grow local builder communities, introduce student founders to our 3D Startup Hub, and coordinate workshops, demo days, and product feedback sessions with our engineering team.",
    eligibility: [
      "Currently enrolled undergraduate or postgraduate student in any technical, design, or management discipline",
      "Active presence in campus developer clubs, entrepreneurship cells, or student communities",
      "Strong written and verbal communication skills with a passion for software products and startups",
      "Available to dedicate 4–6 hours per week for one full academic semester",
    ],
    requirements: [
      "Host at least 2 campus tech sessions, product demos, or founder meetups per semester",
      "Help student teams on your campus discover and onboard onto Imperiial Startup Hub",
      "Share monthly campus pulse updates and product feedback with the Imperiial core team",
      "Maintain professional representation across campus communities and social channels",
    ],
    highlights: [
      "Official Campus Ambassador certificate & letter of recommendation",
      "Direct mentorship from Imperiial engineers and product leads",
      "Priority access to Imperiial internships & featured placement in Startup Hub",
      "Performance rewards, merch credits, and event co-hosting support",
    ],
    updatedAt: "2026-12-22T00:00:00.000Z",
  },
  internship: {
    slug: "internship",
    enabled: true,
    title: "Engineering & Product Internship",
    badge: "INTERNSHIP PROGRAM",
    ctaLabel: "Internship Program",
    summary: "Build production web apps, SaaS tools, AI workflows, and cloud systems alongside the core Imperiial.tech engineering team.",
    description:
      "Our Internship Program gives ambitious students and fresh graduates hands-on ownership on live client and in-house platforms (including MIGME, Startup Hub 3D, and Next.js/Hono microservices). Interns ship real PRs, participate in architecture reviews, and graduate with production-grade systems in their portfolio.",
    eligibility: [
      "Pursuing or recently completed B.Tech / B.E. / BCA / MCA / B.Sc (CS/IT) or equivalent design/engineering degree",
      "Solid fundamentals in TypeScript/JavaScript, React/Next.js, backend APIs, databases, or UI/UX systems",
      "Available for an 8-week to 24-week remote or hybrid engineering engagement",
      "Ability to write clean, maintainable code and collaborate asynchronously via GitHub",
    ],
    requirements: [
      "Demonstrable projects via GitHub, live demos, or prior coursework/freelance engineering",
      "Commitment of 20–35 hours per week during the internship cohort",
      "Willingness to write tests, document work, and respond constructively to code reviews",
      "Reliable laptop and internet connection for daily async standups and weekly demos",
    ],
    highlights: [
      "Work on live production platforms used by real customers — zero busywork",
      "Weekly 1:1 code & architecture reviews with senior engineers",
      "Verified Internship Completion Certificate & PPO (Pre-Placement Offer) opportunity",
      "Stipend / performance incentive based on track, scope, and deliverables",
    ],
    updatedAt: "2026-12-22T00:00:00.000Z",
  },
};

const programSlugSchema = z.enum(PROGRAM_SLUGS);

const optionalHttpsUrlSchema = z
  .string()
  .trim()
  .max(300, "Profile links must be under 300 characters.")
  .optional()
  .default("")
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Profile links must start with https:// and contain no embedded credentials.");

export const programConfigUpdateSchema = z
  .object({
    enabled: z.boolean(),
    title: z.string().trim().min(3, "Title is required.").max(120),
    badge: z.string().trim().min(2, "Badge is required.").max(60),
    ctaLabel: z.string().trim().min(2, "Button/menu label is required.").max(48),
    summary: z.string().trim().min(10, "Summary is required.").max(400),
    description: z.string().trim().min(20, "Description is required.").max(5000),
    eligibility: z.array(z.string().trim().min(2).max(280)).min(1, "Add at least one eligibility point.").max(20),
    requirements: z.array(z.string().trim().min(2).max(280)).min(1, "Add at least one requirement point.").max(20),
    highlights: z.array(z.string().trim().min(2).max(280)).max(20).optional().default([]),
  })
  .strict();

export const programApplicationSchema = z
  .object({
    name: z.string().trim().min(2, "Please enter your full name.").max(120),
    email: z.string().trim().email("Please enter a valid email address.").max(254),
    phone: z
      .string()
      .trim()
      .min(6, "Please enter your phone number.")
      .max(32)
      .regex(/^[0-9+\-\s()]{6,32}$/, "Please enter a valid phone number."),
    universityName: z.string().trim().min(2, "Please enter your university or college name.").max(180),
    course: z.string().trim().min(2, "Please enter your course or degree.").max(160),
    linkedinUrl: optionalHttpsUrlSchema,
    githubUrl: optionalHttpsUrlSchema,
    workExperience: z.string().trim().max(3000).optional().default(""),
    trackOrYear: z.string().trim().min(1, "Please complete this program field.").max(160),
    durationOrClubs: z.string().trim().max(300).optional().default(""),
    motivation: z.string().trim().min(10, "Please tell us a bit more (at least 10 characters).").max(5000),
  })
  .strict();

export const programApplicationReviewSchema = z
  .object({
    reviewStatus: z.enum(PROGRAM_REVIEW_STATUSES).optional(),
    adminReplyNote: z.string().trim().max(4000).optional(),
    isRead: z.boolean().optional(),
    sendEmail: z.boolean().optional().default(false),
  })
  .strict();

function normalizeProgramItem(slug: ProgramSlug, raw: unknown): ProgramConfig {
  const base = DEFAULT_PROGRAMS[slug];
  if (!raw || typeof raw !== "object") return { ...base };
  const record = raw as Record<string, unknown>;
  const stringArray = (value: unknown, fallback: string[]) =>
    Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .map((item) => item.trim())
      : fallback;

  return {
    slug,
    enabled: typeof record.enabled === "boolean" ? record.enabled : base.enabled,
    title: typeof record.title === "string" && record.title.trim() ? record.title.trim() : base.title,
    badge: typeof record.badge === "string" && record.badge.trim() ? record.badge.trim() : base.badge,
    ctaLabel: typeof record.ctaLabel === "string" && record.ctaLabel.trim() ? record.ctaLabel.trim() : base.ctaLabel,
    summary: typeof record.summary === "string" && record.summary.trim() ? record.summary.trim() : base.summary,
    description: typeof record.description === "string" && record.description.trim() ? record.description.trim() : base.description,
    eligibility: stringArray(record.eligibility, base.eligibility),
    requirements: stringArray(record.requirements, base.requirements),
    highlights: stringArray(record.highlights, base.highlights),
    updatedAt: typeof record.updatedAt === "string" && record.updatedAt ? record.updatedAt : base.updatedAt,
  };
}

export async function readProgramsConfig(database: Database): Promise<Record<ProgramSlug, ProgramConfig>> {
  const [row] = await database
    .select({ publishedValue: websiteSettings.publishedValue })
    .from(websiteSettings)
    .where(eq(websiteSettings.key, PROGRAM_CONFIG_SETTING_KEY))
    .limit(1);

  const stored = row?.publishedValue && typeof row.publishedValue === "object"
    ? (row.publishedValue as Record<string, unknown>)
    : {};

  return {
    "campus-ambassador": normalizeProgramItem("campus-ambassador", stored["campus-ambassador"]),
    internship: normalizeProgramItem("internship", stored.internship),
  };
}

function mapReviewStatusToInquiryStatus(reviewStatus: ProgramReviewStatus): "NEW" | "IN_PROGRESS" | "RESOLVED" {
  if (reviewStatus === "PENDING") return "NEW";
  if (reviewStatus === "DISCUSSION") return "IN_PROGRESS";
  return "RESOLVED";
}

function parseProgramSlugFromSubject(subject: string): ProgramSlug {
  return subject.startsWith("[PROGRAM:campus-ambassador]") ? "campus-ambassador" : "internship";
}

type StoredProgramNotes = {
  programSlug: ProgramSlug;
  reviewStatus: ProgramReviewStatus;
  phone: string;
  universityName: string;
  course: string;
  linkedinUrl: string;
  githubUrl: string;
  workExperience: string;
  trackOrYear: string;
  durationOrClubs: string;
  motivation: string;
  adminReplyNote: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
};

function parseStoredProgramNotes(
  row: {
    subject: string;
    message: string;
    status: string;
    internalNotes: string;
  },
): StoredProgramNotes {
  const fallbackSlug = parseProgramSlugFromSubject(row.subject);
  const fallbackReview: ProgramReviewStatus =
    row.status === "IN_PROGRESS" ? "DISCUSSION" : row.status === "RESOLVED" ? "ACCEPTED" : "PENDING";

  try {
    const parsed = JSON.parse(row.internalNotes || "{}") as Record<string, unknown>;
    if (parsed && typeof parsed === "object" && "universityName" in parsed) {
      const slugValue = parsed.programSlug === "campus-ambassador" || parsed.programSlug === "internship"
        ? parsed.programSlug
        : fallbackSlug;
      const reviewValue = PROGRAM_REVIEW_STATUSES.includes(parsed.reviewStatus as ProgramReviewStatus)
        ? (parsed.reviewStatus as ProgramReviewStatus)
        : fallbackReview;
      return {
        programSlug: slugValue,
        reviewStatus: reviewValue,
        phone: typeof parsed.phone === "string" ? parsed.phone : "",
        universityName: typeof parsed.universityName === "string" ? parsed.universityName : "",
        course: typeof parsed.course === "string" ? parsed.course : "",
        linkedinUrl: typeof parsed.linkedinUrl === "string" ? parsed.linkedinUrl : "",
        githubUrl: typeof parsed.githubUrl === "string" ? parsed.githubUrl : "",
        workExperience: typeof parsed.workExperience === "string" ? parsed.workExperience : "",
        trackOrYear: typeof parsed.trackOrYear === "string" ? parsed.trackOrYear : "",
        durationOrClubs: typeof parsed.durationOrClubs === "string" ? parsed.durationOrClubs : "",
        motivation: typeof parsed.motivation === "string" ? parsed.motivation : row.message,
        adminReplyNote: typeof parsed.adminReplyNote === "string" ? parsed.adminReplyNote : "",
        reviewedAt: typeof parsed.reviewedAt === "string" ? parsed.reviewedAt : null,
        reviewedBy: typeof parsed.reviewedBy === "string" ? parsed.reviewedBy : null,
      };
    }
  } catch {
    // Fallback below for non-JSON notes
  }

  return {
    programSlug: fallbackSlug,
    reviewStatus: fallbackReview,
    phone: "",
    universityName: "",
    course: "",
    linkedinUrl: "",
    githubUrl: "",
    workExperience: "",
    trackOrYear: "",
    durationOrClubs: "",
    motivation: row.message,
    adminReplyNote: row.internalNotes || "",
    reviewedAt: null,
    reviewedBy: null,
  };
}

function toApplicationRecord(row: typeof contactSubmissions.$inferSelect): ProgramApplicationRecord {
  const notes = parseStoredProgramNotes(row);
  return {
    id: row.id,
    referenceId: `PRG-${row.id.slice(0, 8).toUpperCase()}`,
    programSlug: notes.programSlug,
    programTitle: DEFAULT_PROGRAMS[notes.programSlug].title,
    name: row.name,
    email: row.email,
    phone: notes.phone,
    universityName: notes.universityName,
    course: notes.course,
    linkedinUrl: notes.linkedinUrl,
    githubUrl: notes.githubUrl,
    workExperience: notes.workExperience,
    trackOrYear: notes.trackOrYear,
    durationOrClubs: notes.durationOrClubs,
    motivation: notes.motivation,
    reviewStatus: notes.reviewStatus,
    adminReplyNote: notes.adminReplyNote,
    isRead: row.isRead,
    reviewedAt: notes.reviewedAt,
    reviewedBy: notes.reviewedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type ProgramsRouteDeps = {
  getDb?: (context: Context<ApiEnv>) => Database;
  requireAdminMiddleware?: MiddlewareHandler<ApiEnv>;
  auditMiddleware?: MiddlewareHandler<ApiEnv>;
  requirePermissionMiddleware?: (permission: AdminPermissionKey) => MiddlewareHandler<ApiEnv>;
};

export function createProgramsRoutes(deps: ProgramsRouteDeps = {}) {
  const resolveDb = deps.getDb ?? ((context: Context<ApiEnv>) => getDatabase(context.env));
  const guardAdmin = deps.requireAdminMiddleware ?? requireAdmin;
  const guardAudit = deps.auditMiddleware ?? auditAdminRequest;
  const guardPermission = deps.requirePermissionMiddleware ?? requirePermission;
  const publicRoutes = new Hono<ApiEnv>();
  const applyRoutes = new Hono<ApiEnv>();
  const adminRoutes = new Hono<ApiEnv>();

  publicRoutes.get("/", async (context) => {
    context.header("Cache-Control", "no-store");
    try {
      const configs = await readProgramsConfig(resolveDb(context));
      const enabled = PROGRAM_SLUGS.map((slug) => configs[slug]).filter((item) => item.enabled);
      return context.json({ success: true as const, data: enabled });
    } catch {
      return context.json({ success: true as const, data: [] });
    }
  });

  publicRoutes.get("/:slug", async (context) => {
    context.header("Cache-Control", "no-store");
    const slugParsed = programSlugSchema.safeParse(context.req.param("slug"));
    if (!slugParsed.success) {
      return jsonError(context, "NOT_FOUND", "Program not found.", 404);
    }
    try {
      const configs = await readProgramsConfig(resolveDb(context));
      const program = configs[slugParsed.data];
      if (!program.enabled) {
        return context.json({
          success: true as const,
          data: {
            slug: program.slug,
            enabled: false,
            title: program.title,
            badge: program.badge,
            ctaLabel: program.ctaLabel,
          },
        });
      }
      return context.json({ success: true as const, data: program });
    } catch {
      return jsonError(context, "PROGRAMS_UNAVAILABLE", "Program details are temporarily unavailable.", 503);
    }
  });

  applyRoutes.post("/:slug/apply", async (context) => {
    context.header("Cache-Control", "no-store");
    const allowedOrigins = context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN;
    if (
      !isRequestOriginAllowed(context, allowedOrigins, "http://localhost:3000") ||
      context.req.header("x-program-form") !== "1"
    ) {
      return jsonError(context, "REQUEST_REJECTED", "This application request could not be verified.", 403);
    }

    const slugParsed = programSlugSchema.safeParse(context.req.param("slug"));
    if (!slugParsed.success) {
      return jsonError(context, "NOT_FOUND", "Program not found.", 404);
    }

    const parsed = await parseJsonBody(context, programApplicationSchema);
    if ("response" in parsed) return parsed.response;

    if (!context.env?.DATABASE_URL && !deps.getDb) {
      return jsonError(context, "PROGRAMS_UNAVAILABLE", "The applications service is not configured.", 503);
    }

    try {
      const database = resolveDb(context);
      const configs = await readProgramsConfig(database);
      const program = configs[slugParsed.data];
      if (!program.enabled) {
        return jsonError(context, "PROGRAM_CLOSED", `${program.title} is currently closed for applications.`, 403);
      }

      const ip = (context.req.header("cf-connecting-ip") ?? context.req.header("x-forwarded-for")?.split(",")[0]?.trim()) || "unknown";
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${context.env?.DATABASE_URL ?? "test"}:${ip}`));
      const ipHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

      const recent = await database
        .select({ value: count() })
        .from(contactSubmissions)
        .where(
          and(
            eq(contactSubmissions.ipHash, ipHash),
            gt(contactSubmissions.createdAt, new Date(Date.now() - 15 * 60 * 1000)),
          ),
        );
      if (Number(recent[0]?.value ?? 0) >= 5) {
        return jsonError(context, "RATE_LIMITED", "Too many applications submitted from this connection. Please wait a bit.", 429);
      }

      const data = parsed.data;
      const trackLabel = slugParsed.data === "internship" ? "Preferred Track" : "Academic Year / Semester";
      const secondaryLabel = slugParsed.data === "internship" ? "Availability / Duration" : "Campus Clubs / Leadership";

      const summaryMessage = [
        `Program: ${program.title}`,
        `Phone: ${data.phone}`,
        `University: ${data.universityName}`,
        `Course: ${data.course}`,
        `${trackLabel}: ${data.trackOrYear}`,
        data.durationOrClubs ? `${secondaryLabel}: ${data.durationOrClubs}` : "",
        data.linkedinUrl ? `LinkedIn: ${data.linkedinUrl}` : "",
        data.githubUrl ? `GitHub: ${data.githubUrl}` : "",
        data.workExperience ? `Previous Experience:\n${data.workExperience}` : "",
        `Application Note:\n${data.motivation}`,
      ]
        .filter(Boolean)
        .join("\n");

      const notesPayload: StoredProgramNotes = {
        programSlug: slugParsed.data,
        reviewStatus: "PENDING",
        phone: data.phone,
        universityName: data.universityName,
        course: data.course,
        linkedinUrl: data.linkedinUrl,
        githubUrl: data.githubUrl,
        workExperience: data.workExperience,
        trackOrYear: data.trackOrYear,
        durationOrClubs: data.durationOrClubs,
        motivation: data.motivation,
        adminReplyNote: "",
        reviewedAt: null,
        reviewedBy: null,
      };

      const subject = `[PROGRAM:${slugParsed.data}] ${data.name} — ${data.universityName}`.slice(0, 160);
      const [created] = await database
        .insert(contactSubmissions)
        .values({
          name: data.name,
          email: data.email,
          subject,
          message: summaryMessage,
          status: "NEW",
          isRead: false,
          internalNotes: JSON.stringify(notesPayload),
          ipHash,
        })
        .returning({ id: contactSubmissions.id });

      const referenceId = created?.id ? `PRG-${created.id.slice(0, 8).toUpperCase()}` : "PRG-NEW";

      if (created?.id && context.env?.DATABASE_URL) {
        const siteOrigin = (context.env.PUBLIC_WEB_ORIGIN || context.env.ADMIN_WEB_ORIGIN || "https://imperiial.tech").replace(/\/$/, "");
        const emailSettings = await getEmailSettings(database, context.env ?? {});
        const supportMailbox = validateEmailAddress(emailSettings.replyTo) ?? "support@imperiialco.tech";
        const recipients = Array.from(new Set([supportMailbox, ...emailSettings.adminRecipients]));

        const adminHtml = `
          <div style="font-family:Inter,Arial,sans-serif;max-width:620px;margin:0 auto;color:#0f172a;">
            <p style="font-size:12px;letter-spacing:0.1em;color:#2563eb;font-weight:700;">${escapeHtml(program.title.toUpperCase())} APPLICATION</p>
            <h2 style="margin:6px 0 12px;">New Application from ${escapeHtml(data.name)}</h2>
            <p style="color:#475569;">Reference: <strong>${escapeHtml(referenceId)}</strong></p>
            <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
              <tr><td style="padding:8px 0;color:#64748b;width:170px;">Email</td><td style="padding:8px 0;"><strong>${escapeHtml(data.email)}</strong></td></tr>
              <tr><td style="padding:8px 0;color:#64748b;">Phone</td><td style="padding:8px 0;"><strong>${escapeHtml(data.phone)}</strong></td></tr>
              <tr><td style="padding:8px 0;color:#64748b;">University</td><td style="padding:8px 0;">${escapeHtml(data.universityName)}</td></tr>
              <tr><td style="padding:8px 0;color:#64748b;">Course</td><td style="padding:8px 0;">${escapeHtml(data.course)}</td></tr>
              <tr><td style="padding:8px 0;color:#64748b;">${escapeHtml(trackLabel)}</td><td style="padding:8px 0;">${escapeHtml(data.trackOrYear)}</td></tr>
              ${data.durationOrClubs ? `<tr><td style="padding:8px 0;color:#64748b;">${escapeHtml(secondaryLabel)}</td><td style="padding:8px 0;">${escapeHtml(data.durationOrClubs)}</td></tr>` : ""}
              ${data.linkedinUrl ? `<tr><td style="padding:8px 0;color:#64748b;">LinkedIn</td><td style="padding:8px 0;"><a href="${escapeHtml(data.linkedinUrl)}">${escapeHtml(data.linkedinUrl)}</a></td></tr>` : ""}
              ${data.githubUrl ? `<tr><td style="padding:8px 0;color:#64748b;">GitHub</td><td style="padding:8px 0;"><a href="${escapeHtml(data.githubUrl)}">${escapeHtml(data.githubUrl)}</a></td></tr>` : ""}
            </table>
            ${data.workExperience ? `<p><strong>Previous Work Experience:</strong><br/>${escapeHtml(data.workExperience).replaceAll("\n", "<br/>")}</p>` : ""}
            <p><strong>Applicant Note:</strong><br/>${escapeHtml(data.motivation).replaceAll("\n", "<br/>")}</p>
            <p style="margin-top:20px;"><a href="${escapeHtml(`${siteOrigin}/admin/website/programs`)}" style="display:inline-block;padding:10px 18px;border-radius:99px;background:#0a1020;color:#ffffff;text-decoration:none;font-weight:600;">Review in Admin Portal</a></p>
          </div>
        `;

        const applicantHtml = `
          <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;">
            <p style="font-size:12px;letter-spacing:0.1em;color:#2563eb;font-weight:700;">IMPERIIAL.TECH</p>
            <h2 style="margin:6px 0 12px;">Application Received — ${escapeHtml(program.title)}</h2>
            <p>Hi ${escapeHtml(data.name)},</p>
            <p>Thank you for applying to the <strong>${escapeHtml(program.title)}</strong> at Imperiial.tech. Your application has been logged under reference <strong>${escapeHtml(referenceId)}</strong>.</p>
            <p>Our team reviews applications regularly and will reach out via email or phone (${escapeHtml(data.phone)}) with next steps.</p>
            <p style="color:#64748b;font-size:13px;">Questions? Reply to this email or reach us at support@imperiialco.tech.</p>
          </div>
        `;

        await dispatchEmailBackground(
          context,
          Promise.all([
            ...recipients.map((recipient) =>
              sendTransactionalEmail(database, context.env ?? {}, {
                to: recipient,
                subject: `New ${program.ctaLabel} Application: ${data.name} (${referenceId})`,
                html: adminHtml,
                text: `${program.title} Application (${referenceId})\n\n${summaryMessage}`,
                idempotencyKey: `program:admin:${created.id}:${recipient}`,
              }),
            ),
            sendTransactionalEmail(database, context.env ?? {}, {
              to: data.email,
              subject: `Application Received — ${program.title} (${referenceId})`,
              html: applicantHtml,
              text: `Hi ${data.name},\n\nThank you for applying to ${program.title} at Imperiial.tech.\nReference: ${referenceId}\n\nWe will reach out via email or phone with next steps.`,
              idempotencyKey: `program:confirm:${created.id}`,
            }),
          ]),
        );
      }

      return context.json(
        {
          success: true as const,
          data: { id: created?.id ?? "", referenceId, programTitle: program.title },
          message: "Application submitted successfully.",
        },
        201,
      );
    } catch {
      return jsonError(context, "APPLICATION_FAILED", "We could not save your application right now. Please try again.", 503);
    }
  });

  adminRoutes.get("/config", guardAdmin, guardPermission("website.read"), async (context) => {
    try {
      const configs = await readProgramsConfig(resolveDb(context));
      return context.json({
        success: true as const,
        data: PROGRAM_SLUGS.map((slug) => configs[slug]),
      });
    } catch {
      return jsonError(context, "CMS_UNAVAILABLE", "Program settings could not be loaded.", 503);
    }
  });

  adminRoutes.put("/:slug/config", guardAdmin, guardAudit, guardPermission("website.manage"), async (context) => {
    const slugParsed = programSlugSchema.safeParse(context.req.param("slug"));
    if (!slugParsed.success) {
      return jsonError(context, "NOT_FOUND", "Program not found.", 404);
    }

    const parsed = await parseJsonBody(context, programConfigUpdateSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const database = resolveDb(context);
      const current = await readProgramsConfig(database);
      const nextProgram: ProgramConfig = {
        slug: slugParsed.data,
        ...parsed.data,
        updatedAt: new Date().toISOString(),
      };
      const nextAll: Record<ProgramSlug, ProgramConfig> = {
        ...current,
        [slugParsed.data]: nextProgram,
      };

      const adminUser = context.get("admin");
      const [existing] = await database
        .select({ key: websiteSettings.key })
        .from(websiteSettings)
        .where(eq(websiteSettings.key, PROGRAM_CONFIG_SETTING_KEY))
        .limit(1);

      if (existing) {
        await database
          .update(websiteSettings)
          .set({
            draftValue: nextAll,
            publishedValue: nextAll,
            updatedBy: adminUser?.id ?? null,
            updatedAt: new Date(),
          })
          .where(eq(websiteSettings.key, PROGRAM_CONFIG_SETTING_KEY));
      } else {
        await database.insert(websiteSettings).values({
          key: PROGRAM_CONFIG_SETTING_KEY,
          draftValue: nextAll,
          publishedValue: nextAll,
          updatedBy: adminUser?.id ?? null,
        });
      }

      return context.json({ success: true as const, data: nextProgram });
    } catch {
      return jsonError(context, "UPDATE_FAILED", "Program configuration could not be updated.", 400);
    }
  });

  adminRoutes.get("/applications", guardAdmin, guardPermission("inquiries.read"), async (context) => {
    const programFilter = context.req.query("program") ?? "all";
    const statusFilter = context.req.query("reviewStatus") ?? "all";
    try {
      const filters: SQL[] = [];
      if (programFilter === "campus-ambassador" || programFilter === "internship") {
        filters.push(ilike(contactSubmissions.subject, `[PROGRAM:${programFilter}]%`));
      } else {
        filters.push(ilike(contactSubmissions.subject, "[PROGRAM:%"));
      }

      const rows = await resolveDb(context)
        .select()
        .from(contactSubmissions)
        .where(and(...filters))
        .orderBy(desc(contactSubmissions.createdAt))
        .limit(300);

      let records = rows.map(toApplicationRecord);
      if (PROGRAM_REVIEW_STATUSES.includes(statusFilter as ProgramReviewStatus)) {
        records = records.filter((item) => item.reviewStatus === statusFilter);
      }

      return context.json({ success: true as const, data: records });
    } catch {
      return jsonError(context, "CMS_UNAVAILABLE", "Program applications could not be loaded.", 503);
    }
  });

  adminRoutes.patch("/applications/:id", guardAdmin, guardAudit, guardPermission("inquiries.manage"), async (context) => {
    const idParsed = z.string().uuid().safeParse(context.req.param("id"));
    if (!idParsed.success) {
      return jsonError(context, "INVALID_ID", "Application identifier is invalid.");
    }

    const parsed = await parseJsonBody(context, programApplicationReviewSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const database = resolveDb(context);
      const [existing] = await database
        .select()
        .from(contactSubmissions)
        .where(eq(contactSubmissions.id, idParsed.data))
        .limit(1);

      if (!existing || !existing.subject.startsWith("[PROGRAM:")) {
        return jsonError(context, "NOT_FOUND", "Program application not found.", 404);
      }

      const currentNotes = parseStoredProgramNotes(existing);
      const adminUser = context.get("admin");
      const nextReviewStatus = parsed.data.reviewStatus ?? currentNotes.reviewStatus;
      const nextReplyNote = parsed.data.adminReplyNote ?? currentNotes.adminReplyNote;
      const nowIso = new Date().toISOString();

      const updatedNotes: StoredProgramNotes = {
        ...currentNotes,
        reviewStatus: nextReviewStatus,
        adminReplyNote: nextReplyNote,
        reviewedAt: parsed.data.reviewStatus ? nowIso : currentNotes.reviewedAt,
        reviewedBy: parsed.data.reviewStatus ? (adminUser?.email ?? "Admin") : currentNotes.reviewedBy,
      };

      const [updated] = await database
        .update(contactSubmissions)
        .set({
          status: mapReviewStatusToInquiryStatus(nextReviewStatus),
          isRead: parsed.data.isRead ?? true,
          internalNotes: JSON.stringify(updatedNotes),
          updatedAt: new Date(),
        })
        .where(eq(contactSubmissions.id, existing.id))
        .returning();

      if (!updated) {
        return jsonError(context, "NOT_FOUND", "Program application not found.", 404);
      }

      const record = toApplicationRecord(updated);

      if (parsed.data.sendEmail && context.env?.DATABASE_URL) {
        const statusLabel =
          nextReviewStatus === "ACCEPTED"
            ? "Accepted"
            : nextReviewStatus === "REJECTED"
              ? "Not Selected"
              : nextReviewStatus === "DISCUSSION"
                ? "Shortlisted for Discussion"
                : "Under Review";
        const noteBlock = nextReplyNote
          ? `<p><strong>Message from Imperiial Team:</strong><br/>${escapeHtml(nextReplyNote).replaceAll("\n", "<br/>")}</p>`
          : "";
        const emailHtml = `
          <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;">
            <p style="font-size:12px;letter-spacing:0.1em;color:#2563eb;font-weight:700;">IMPERIIAL.TECH PROGRAMS</p>
            <h2 style="margin:6px 0 12px;">Application Update — ${escapeHtml(record.programTitle)}</h2>
            <p>Hi ${escapeHtml(record.name)},</p>
            <p>Your application (Reference: <strong>${escapeHtml(record.referenceId)}</strong>) status has been updated to: <strong>${escapeHtml(statusLabel)}</strong>.</p>
            ${noteBlock}
            <p style="color:#64748b;font-size:13px;">You can reply directly to this email or write to support@imperiialco.tech for any questions.</p>
          </div>
        `;
        await dispatchEmailBackground(
          context,
          sendTransactionalEmail(database, context.env ?? {}, {
            to: record.email,
            subject: `Update on your ${record.programTitle} application (${record.referenceId})`,
            html: emailHtml,
            text: `Hi ${record.name},\n\nYour ${record.programTitle} application (${record.referenceId}) status is now: ${statusLabel}.\n${nextReplyNote ? `\nNote from Imperiial Team:\n${nextReplyNote}\n` : ""}`,
            idempotencyKey: `program:status:${record.id}:${nextReviewStatus}:${updated.updatedAt.getTime()}`,
          }),
        );
      }

      return context.json({ success: true as const, data: record });
    } catch {
      return jsonError(context, "UPDATE_FAILED", "The application could not be updated.", 400);
    }
  });

  adminRoutes.delete("/applications/:id", guardAdmin, guardAudit, guardPermission("inquiries.manage"), async (context) => {
    const idParsed = z.string().uuid().safeParse(context.req.param("id"));
    if (!idParsed.success) {
      return jsonError(context, "INVALID_ID", "Application identifier is invalid.");
    }
    try {
      const [deleted] = await resolveDb(context)
        .delete(contactSubmissions)
        .where(and(eq(contactSubmissions.id, idParsed.data), ilike(contactSubmissions.subject, "[PROGRAM:%")))
        .returning({ id: contactSubmissions.id });
      if (!deleted) {
        return jsonError(context, "NOT_FOUND", "Program application not found.", 404);
      }
      return context.json({ success: true as const, data: deleted });
    } catch {
      return jsonError(context, "DELETE_FAILED", "The application could not be deleted.", 400);
    }
  });

  return { publicRoutes, applyRoutes, adminRoutes };
}

const defaultRoutes = createProgramsRoutes();
export const programsPublicRoutes = defaultRoutes.publicRoutes;
export const programsApplyRoutes = defaultRoutes.applyRoutes;
export const programsAdminRoutes = defaultRoutes.adminRoutes;
