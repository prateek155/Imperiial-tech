import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = {
  ...createPageMetadata({
    title: "Startup Owner Portal",
    description: "Register your company, upload media, request a Startup City plot, and customize your building in Imperiial Startup Hub.",
    path: "/startup-hub/portal",
  }),
  robots: { index: false, follow: false },
};

export default function StartupPortalLayout({ children }: { children: ReactNode }) {
  return children;
}
