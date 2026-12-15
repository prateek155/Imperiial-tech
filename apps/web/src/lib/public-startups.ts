import {
  STARTUP_DISTRICTS,
  type PublicCitySnapshot,
  type PublicStartupProfile,
  type StartupDirectoryData,
  type StartupDirectoryQuery,
} from "@imperiial/types";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export function emptyCitySnapshot(): PublicCitySnapshot {
  const coords: Record<string, { x: number; z: number; color: string }> = {
    technology: { x: -42, z: -21, color: "#3ca8e6" },
    finance: { x: 0, z: -21, color: "#46d2e3" },
    commerce: { x: 42, z: -21, color: "#a57af0" },
    health: { x: -42, z: 21, color: "#5bd5a1" },
    education: { x: 0, z: 21, color: "#e4b762" },
    innovation: { x: 42, z: 21, color: "#eb80ba" },
  };
  return {
    source: "fallback",
    districts: STARTUP_DISTRICTS.map((district, index) => {
      const c = coords[district.slug] ?? { x: 0, z: 0, color: "#3ca8e6" };
      return {
        id: district.slug,
        slug: district.slug,
        name: district.name,
        industry: district.industry,
        description: district.description,
        symbol: district.symbol,
        accent: district.accent,
        color: c.color,
        imageUrl: null,
        centerX: c.x,
        centerZ: c.z,
        width: 38,
        depth: 34,
        position: index,
        startupCount: 0,
      };
    }),
    roads: [
      { id: "innovation-avenue", slug: "innovation-avenue", name: "Innovation Avenue", displayName: "Innovation Avenue", districtId: null, districtSlug: null, roadType: "avenue", posX: 0, posZ: 0, width: 6.4, length: 130, rotation: 0 },
      { id: "technology-way", slug: "technology-way", name: "Technology Way", displayName: "Technology Way", districtId: null, districtSlug: "technology", roadType: "way", posX: -21, posZ: 0, width: 6.2, length: 84, rotation: Math.PI / 2 },
      { id: "commerce-boulevard", slug: "commerce-boulevard", name: "Commerce Boulevard", displayName: "Commerce Boulevard", districtId: null, districtSlug: "commerce", roadType: "boulevard", posX: 21, posZ: 0, width: 6.2, length: 84, rotation: Math.PI / 2 },
    ],
    plots: [],
    templates: [],
    buildings: [],
    appearance: {
      skyColor: "#08131f",
      fogColor: "#08131f",
      accentColor: "#34a7dc",
      ambientIntensity: 0.72,
      landmarkTitle: "IMPERIIAL STARTUP CITY",
      welcomeBanner: "Live city infrastructure",
    },
  };
}

export async function getPublicCitySnapshot(): Promise<PublicCitySnapshot> {
  if (!apiBase) return emptyCitySnapshot();
  try {
    const response = await fetch(`${apiBase}/public/startups/city`, { next: { revalidate: 60 } });
    if (!response.ok) return emptyCitySnapshot();
    const body = await response.json() as { success?: boolean; data?: PublicCitySnapshot };
    return body.success && body.data ? body.data : emptyCitySnapshot();
  } catch {
    return emptyCitySnapshot();
  }
}

export function emptyStartupDirectory(): StartupDirectoryData {
  return {
    status: "awaiting-approved-startups",
    items: [],
    total: 0,
    page: 1,
    pageSize: 12,
    totalPages: 0,
    districts: STARTUP_DISTRICTS.map((district) => ({ ...district, startupCount: 0 })),
  };
}

export function startupDirectoryUrl(query: StartupDirectoryQuery = {}) {
  if (!apiBase) return null;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const suffix = params.size ? `?${params.toString()}` : "";
  return `${apiBase}/public/startups${suffix}`;
}

export async function getPublicStartupDirectory(query: StartupDirectoryQuery = {}): Promise<StartupDirectoryData> {
  const url = startupDirectoryUrl(query);
  if (!url) return emptyStartupDirectory();

  try {
    const response = await fetch(url, { next: { revalidate: 60 } });
    if (!response.ok) return emptyStartupDirectory();
    const body = await response.json() as { success?: boolean; data?: StartupDirectoryData };
    return body.success && body.data ? body.data : emptyStartupDirectory();
  } catch {
    return emptyStartupDirectory();
  }
}

export async function getPublicStartupProfile(slug: string): Promise<PublicStartupProfile | null> {
  if (!apiBase) return null;
  try {
    const response = await fetch(`${apiBase}/public/startups/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
    if (!response.ok) return null;
    const body = await response.json() as { success?: boolean; data?: PublicStartupProfile };
    return body.success && body.data ? body.data : null;
  } catch {
    return null;
  }
}
