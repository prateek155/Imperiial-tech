import type { NextConfig } from "next";
import { getWebSecurityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Limit Windows build-worker fan-out for the managed OneDrive workspace.
  ...(process.platform === "win32" ? { experimental: { cpus: 1 } } : {}),
  async headers() {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/api\/v1\/?$/, "") || "https://imperiial.tech";
    return [
      {
        source: "/(.*)",
        headers: getWebSecurityHeaders(apiBase),
      },
    ];
  },
};

export default nextConfig;
