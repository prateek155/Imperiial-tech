"use client";

export type CmsContentStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type CmsRow = Record<string, unknown> & { id: string; status?: CmsContentStatus; updatedAt?: string };

function apiBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
}

export async function cmsRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = apiBase();
  if (!base) throw new Error("The API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL.");
  const method = init.method?.toUpperCase() ?? "GET";
  const response = await fetch(`${base}/admin/cms${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: {
      ...(method === "GET" ? {} : { "Content-Type": "application/json", "X-Admin-Request": "1" }),
      ...init.headers,
    },
  });
  let payload: { data?: T; error?: { message?: string } } = {};
  try { payload = await response.json() as typeof payload; } catch { /* handled below */ }
  if (!response.ok) throw new Error(payload.error?.message ?? `CMS request failed (${response.status}).`);
  return payload.data as T;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function asList(value: unknown): string[] {
  return Array.isArray(value) ? value.map((entry) => String(entry)) : [];
}

