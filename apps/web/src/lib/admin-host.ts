export function isAdminPortalHost(host: string): boolean {
  if (
    process.env.NEXT_PUBLIC_PORTAL_MODE === "admin" ||
    process.env.NEXT_PUBLIC_APP_MODE === "admin" ||
    process.env.ADMIN_ONLY_PORTAL === "true"
  ) {
    return true;
  }

  const cleanHost = host.split(":")[0]?.toLowerCase() ?? "";
  if (
    cleanHost.startsWith("admin.") ||
    cleanHost.startsWith("imperiial-admin") ||
    cleanHost.includes("-admin.")
  ) {
    return true;
  }

  const configuredSite = (process.env.NEXT_PUBLIC_SITE_URL ?? "").toLowerCase();
  return configuredSite.includes("://admin.") || configuredSite.includes("imperiial-admin");
}
