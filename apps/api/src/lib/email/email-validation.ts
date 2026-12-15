const SIMPLE_EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n\0]+/g, " ").trim();
}

export function validateEmailAddress(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return null;
  if (/[\r\n\0<>]/.test(trimmed)) return null;
  const normalized = trimmed.toLowerCase();
  if (!SIMPLE_EMAIL_PATTERN.test(normalized)) return null;
  const [local, domain] = normalized.split("@");
  if (!local || !domain || local.length > 64 || domain.startsWith(".") || domain.endsWith(".")) {
    return null;
  }
  return normalized;
}

export function parseRecipientList(raw: unknown, maxRecipients = 10): string[] {
  const candidates = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(",")
      : [];
  const valid: string[] = [];
  for (const item of candidates) {
    const email = validateEmailAddress(item);
    if (email && !valid.includes(email)) {
      valid.push(email);
      if (valid.length >= maxRecipients) break;
    }
  }
  return valid;
}

export function maskEmailAddress(email: string): string {
  const clean = email.trim().toLowerCase();
  const atIndex = clean.indexOf("@");
  if (atIndex <= 0) return "***";
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const prefix = local.length <= 2 ? local.slice(0, 1) : `${local.slice(0, 2)}***`;
  return `${prefix}@${domain}`;
}

export async function hashEmailForLog(email: string): Promise<string> {
  const clean = email.trim().toLowerCase();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clean));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export function safeEmailActionUrl(raw: unknown, fallbackOrigin = "https://imperiial.tech"): string {
  if (typeof raw !== "string") return fallbackOrigin;
  const trimmed = raw.trim();
  if (!trimmed) return fallbackOrigin;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !/[\u0000-\u001f]/.test(trimmed)) {
    return `${fallbackOrigin.replace(/\/$/, "")}${trimmed}`;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:" || (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1"))) {
      return url.toString();
    }
    return fallbackOrigin;
  } catch {
    return fallbackOrigin;
  }
}

export function escapeHtml(value: unknown): string {
  const str = typeof value === "string" ? value : value === null || value === undefined ? "" : String(value);
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function validateTemplateVariables(
  requiredKeys: readonly string[],
  provided: Record<string, string | number | boolean | null | undefined>,
): { valid: boolean; missing: string[]; sanitized: Record<string, string> } {
  const sanitized: Record<string, string> = {};
  for (const [key, val] of Object.entries(provided)) {
    if (val === null || val === undefined) continue;
    sanitized[key] = stripHeaderNewlines(String(val)).slice(0, 2000);
  }
  const missing = requiredKeys.filter((key) => !sanitized[key] || sanitized[key].trim().length === 0);
  return { valid: missing.length === 0, missing, sanitized };
}
