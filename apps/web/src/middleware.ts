import { NextResponse, type NextRequest } from "next/server";
import { isAdminPortalHost } from "@/lib/admin-host";

const STATIC_PREFIXES = [
  "/_next",
  "/brand",
  "/models",
  "/favicon.ico",
  "/icon.png",
  "/apple-icon.png",
  "/manifest.webmanifest",
  "/robots.txt",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const host =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.hostname ||
    "";

  if (!isAdminPortalHost(host)) {
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname === "/admin/" || !pathname.startsWith("/admin")) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/:path*"],
};
