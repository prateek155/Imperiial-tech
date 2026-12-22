import { z } from "zod";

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
  updatedAt?: string;
};

export type ProgramClosedState = {
  slug: ProgramSlug;
  enabled: false;
  title: string;
  badge?: string;
  ctaLabel?: string;
};

export type ProgramPublicResponse = ProgramConfig | ProgramClosedState;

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

const optionalHttpsUrlSchema = z
  .string()
  .trim()
  .max(300, "Links must be under 300 characters.")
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
  }, "Please enter a full URL starting with https://");

export const programApplicationSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name.").max(120),
  email: z.string().trim().email("Please enter a valid email address.").max(254),
  phone: z
    .string()
    .trim()
    .min(6, "Please enter a valid phone number.")
    .max(32)
    .regex(/^[0-9+\-\s()]{6,32}$/, "Please enter a valid phone number."),
  universityName: z.string().trim().min(2, "Please enter your university or college name.").max(180),
  course: z.string().trim().min(2, "Please enter your course or degree.").max(160),
  linkedinUrl: optionalHttpsUrlSchema,
  githubUrl: optionalHttpsUrlSchema,
  workExperience: z.string().trim().max(3000).optional().default(""),
  trackOrYear: z.string().trim().min(1, "Please complete this required program field.").max(160),
  durationOrClubs: z.string().trim().max(300).optional().default(""),
  motivation: z.string().trim().min(10, "Please tell us a little more (at least 10 characters).").max(5000),
});

export type ProgramApplicationValues = z.infer<typeof programApplicationSchema>;

export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function programHref(slug: ProgramSlug): string {
  return slug === "campus-ambassador" ? "/campus-ambassador" : "/internship";
}

export const INTERNSHIP_TRACKS = [
  "Full-Stack Web Engineering (Next.js / TypeScript)",
  "Backend & Cloud APIs (Hono / PostgreSQL / Workers)",
  "Mobile App Development",
  "AI Integration & Workflow Automation",
  "UI/UX Design & Interactive Systems",
] as const;

export const ACADEMIC_YEARS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "Final Year / 4th Year",
  "Postgraduate / Masters",
] as const;
