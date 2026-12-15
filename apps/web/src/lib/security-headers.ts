export type SecurityHeaderEntry = {
  key: string;
  value: string;
};

export function buildContentSecurityPolicy(apiOrigin = "https://imperiial.tech"): string {
  const normalizedApi = apiOrigin.replace(/\/$/, "");
  const connectSources = [
    "'self'",
    normalizedApi,
    "https://imperiial.tech",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://www.googleapis.com",
    "https://*.firebaseapp.com",
    "https://*.r2.cloudflarestorage.com",
    "https:",
    "blob:",
    "data:",
  ];

  if (process.env.NODE_ENV !== "production") {
    connectSources.push("http://127.0.0.1:8787", "http://localhost:8787", "ws://localhost:3000", "ws://127.0.0.1:3000");
  }

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://apis.google.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "font-src 'self' data:",
    `connect-src ${[...new Set(connectSources)].join(" ")}`,
    "worker-src 'self' blob:",
    "frame-src 'self' https://*.firebaseapp.com",
  ].join("; ");
}

export function getWebSecurityHeaders(apiOrigin?: string): SecurityHeaderEntry[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(apiOrigin) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  ];
}
