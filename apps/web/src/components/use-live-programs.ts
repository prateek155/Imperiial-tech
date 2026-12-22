"use client";

import { useEffect, useState } from "react";
import type { ProgramConfig } from "@/lib/programs";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export function useLivePrograms(initialPrograms: ProgramConfig[] = []) {
  const [livePrograms, setLivePrograms] = useState<ProgramConfig[] | null>(null);

  useEffect(() => {
    if (!apiBase) return;
    let active = true;

    async function refresh() {
      try {
        const res = await fetch(`${apiBase}/public/programs`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { success?: boolean; data?: ProgramConfig[] };
        if (active && json.success && Array.isArray(json.data)) {
          setLivePrograms(json.data);
        }
      } catch {
        // Keep initial SSR data when network fails
      }
    }

    void refresh();
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return livePrograms ?? initialPrograms;
}
