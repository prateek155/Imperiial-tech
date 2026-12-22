"use client";

import { ArrowUpRight, BriefcaseBusiness, GraduationCap } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLivePrograms } from "@/components/use-live-programs";
import { programHref, type ProgramConfig } from "@/lib/programs";

export function ProgramFloatingButtons({
  initialPrograms = [],
}: {
  initialPrograms?: ProgramConfig[];
}) {
  const pathname = usePathname();
  const programs = useLivePrograms(initialPrograms);
  const [nearFooter, setNearFooter] = useState(false);

  const hideFloatingWidget =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/startup-hub/explore") ||
    pathname.startsWith("/startup-hub/portal");

  useEffect(() => {
    if (hideFloatingWidget) return;
    const footer = document.querySelector(".site-footer");
    if (!footer || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setNearFooter(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.08 },
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, [hideFloatingWidget]);

  const visiblePrograms = programs.filter((program) => {
    if (!program.enabled) return false;
    const href = programHref(program.slug);
    return pathname !== href;
  });

  if (hideFloatingWidget || nearFooter || visiblePrograms.length === 0) {
    return null;
  }

  return (
    <div className="ws-program-float-stack" aria-label="Open application programs">
      {visiblePrograms.map((program) => {
        const href = programHref(program.slug);
        const isAmbassador = program.slug === "campus-ambassador";
        return (
          <Link
            key={program.slug}
            href={href}
            className={`ws-program-float-pill ${isAmbassador ? "is-ambassador" : "is-internship"}`}
          >
            <span className="ws-program-float-icon" aria-hidden="true">
              {isAmbassador ? <GraduationCap size={15} /> : <BriefcaseBusiness size={15} />}
            </span>
            <span className="ws-program-float-copy">
              <strong>{program.ctaLabel}</strong>
              <span>{isAmbassador ? "Apply for campus role" : "Open cohorts"}</span>
            </span>
            <ArrowUpRight size={15} className="ws-program-float-arrow" aria-hidden="true" />
          </Link>
        );
      })}
    </div>
  );
}
