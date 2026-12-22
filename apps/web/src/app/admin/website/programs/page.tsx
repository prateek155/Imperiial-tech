import type { Metadata } from "next";
import { ProgramsManager } from "./programs-manager";

export const metadata: Metadata = {
  title: "Programs & Hiring",
  robots: { index: false, follow: false },
};

export default function AdminProgramsPage() {
  return <ProgramsManager />;
}
