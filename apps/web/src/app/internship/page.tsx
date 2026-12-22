import type { Metadata } from "next";
import { ProgramPageView } from "@/components/program-page-view";
import { getPublicProgram } from "@/lib/public-cms";

export const revalidate = 15;

export const metadata: Metadata = {
  title: "Internship Program",
  description:
    "Apply for the Imperiial.tech Engineering & Product Internship — review eligibility, requirements, and apply online.",
};

export default async function InternshipPage() {
  const program = await getPublicProgram("internship");
  return <ProgramPageView slug="internship" initialData={program} />;
}
