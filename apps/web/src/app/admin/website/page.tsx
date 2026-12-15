import type { Metadata } from "next";
import { AdminDashboard } from "../dashboard/admin-dashboard";
import { CmsDashboard } from "./cms-dashboard";

export const metadata: Metadata = { title: "Website Management", robots: { index: false, follow: false } };

export default function WebsiteManagementPage() {
  return <AdminDashboard pageTitle="Website Management" requiredPermission="website.read"><CmsDashboard /></AdminDashboard>;
}
