import type { Metadata } from "next";
import { LeadsManager } from "./leads-manager";

export const metadata: Metadata = {
  title: "Leads Directory",
  robots: { index: false, follow: false },
};

export default function AdminLeadsPage() {
  return <LeadsManager />;
}
