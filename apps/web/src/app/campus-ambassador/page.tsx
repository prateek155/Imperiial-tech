import type { Metadata } from "next";
import { ProgramPageView } from "@/components/program-page-view";
import { getPublicProgram } from "@/lib/public-cms";

export const revalidate = 15;

export const metadata: Metadata = {
  title: "Campus Ambassador Program",
  description:
    "Represent Imperiial.tech on your college campus — host workshops, guide student builders, and apply online.",
};

export default async function CampusAmbassadorPage() {
  const program = await getPublicProgram("campus-ambassador");
  return <ProgramPageView slug="campus-ambassador" initialData={program} />;
}
