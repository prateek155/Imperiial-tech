import type { NextConfig } from "next";
import { getWebSecurityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  experimental: {
    // Limit Windows build-worker fan-out for the managed OneDrive workspace.
    ...(process.platform === "win32" ? { cpus: 1 } : {}),
    optimizePackageImports: ["lucide-react", "motion"],
  },
  async headers() {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/api\/v1\/?$/, "") || "https://imperiial.tech";
    return [
      {
        source: "/brand/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/models/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/(.*)",
        headers: getWebSecurityHeaders(apiBase),
      },
    ];
  },
};

export default nextConfig;
