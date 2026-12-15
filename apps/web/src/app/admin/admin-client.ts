"use client";

function apiBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
}

export async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = apiBase();
  if (!base) throw new Error("The API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL.");
  const method = init.method?.toUpperCase() ?? "GET";
  const response = await fetch(`${base}/admin${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: {
      ...(method === "GET" ? {} : { "Content-Type": "application/json", "X-Admin-Request": "1" }),
      ...init.headers,
    },
  });
  let payload: { data?: T; message?: string; error?: { message?: string } } = {};
  try {
    payload = await response.json() as typeof payload;
  } catch {
    // Handled below
  }
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `Admin request failed (${response.status}).`);
  }
  return payload.data as T;
}

export async function ownerRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = apiBase();
  if (!base) throw new Error("The API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL.");
  const method = init.method?.toUpperCase() ?? "GET";
  const response = await fetch(`${base}/owner${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: {
      ...(method === "GET" ? {} : { "Content-Type": "application/json", "X-Owner-Request": "1" }),
      ...init.headers,
    },
  });
  let payload: { data?: T; message?: string; error?: { message?: string } } = {};
  try {
    payload = await response.json() as typeof payload;
  } catch {
    // Handled below
  }
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `Owner portal request failed (${response.status}).`);
  }
  return payload.data as T;
}
