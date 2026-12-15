import {
  STARTUP_DISTRICTS,
  type CityBuildingTemplate,
  type PublicCityAppearance,
  type PublicCityPlot,
  type PublicCityRoad,
  type PublicCitySnapshot,
  type PublicStartup,
  type StartupCityBuildingPlacement,
  type StartupDistrictSlug,
} from "@imperiial/types";

export type StartupCityDistrictLayout = {
  slug: StartupDistrictSlug | string;
  name: string;
  industry: string;
  description: string;
  symbol: string;
  accent: string;
  color: string;
  center: readonly [number, number];
  size: readonly [number, number];
};

export type StartupCityBuilding = StartupCityBuildingPlacement & {
  districtSlug: StartupDistrictSlug | string;
  startupId: string | null;
  startup: PublicStartup | null;
  infrastructure: boolean;
  nameboardText?: string | null;
  logoUrl?: string | null;
  modelUrl?: string | null;
  dimensions?: { width: number; depth: number; height: number; floors: number } | undefined;
};

export type StartupCitySceneData = {
  districts: StartupCityDistrictLayout[];
  roads: PublicCityRoad[];
  plots: PublicCityPlot[];
  buildings: StartupCityBuilding[];
  appearance: PublicCityAppearance;
};

const districtLocations: Record<StartupDistrictSlug, { center: readonly [number, number]; color: string }> = {
  technology: { center: [-42, -21], color: "#3ca8e6" },
  finance: { center: [0, -21], color: "#46d2e3" },
  commerce: { center: [42, -21], color: "#a57af0" },
  health: { center: [-42, 21], color: "#5bd5a1" },
  education: { center: [0, 21], color: "#e4b762" },
  innovation: { center: [42, 21], color: "#eb80ba" },
};

export const STARTUP_CITY_DISTRICTS: StartupCityDistrictLayout[] = STARTUP_DISTRICTS.map((district) => ({
  ...district,
  ...districtLocations[district.slug],
  size: [38, 34],
}));

const templates: StartupCityBuildingPlacement["template"][] = [
  "startup-office",
  "corporate-midrise",
  "glass-skyscraper",
  "premium-hq",
  "innovation-campus",
];

const blockLayout: readonly { offset: readonly [number, number]; template: StartupCityBuildingPlacement["template"]; scale: readonly [number, number, number] }[] = [
  { offset: [-11, -8], template: "startup-office", scale: [1, 1, 1] },
  { offset: [2, -8], template: "corporate-midrise", scale: [0.9, 1, 0.9] },
  { offset: [-9, 8], template: "glass-skyscraper", scale: [0.78, 1, 0.78] },
  { offset: [8, 8], template: "premium-hq", scale: [0.82, 1, 0.82] },
  { offset: [14, -1], template: "innovation-campus", scale: [0.65, 0.72, 0.65] },
];

/** Fixed visual architecture, not company records or building allocations. */
export const STARTUP_CITY_INFRASTRUCTURE: StartupCityBuilding[] = STARTUP_CITY_DISTRICTS.flatMap((district) =>
  blockLayout.map((building, index) => ({
    id: `city-${district.slug}-structure-${index + 1}`,
    districtSlug: district.slug,
    position: [district.center[0] + building.offset[0], 0, district.center[1] + building.offset[1]] as const,
    rotation: index % 2 ? Math.PI * 0.5 : 0,
    scale: building.scale,
    template: building.template,
    color: district.color,
    startupId: null,
    startup: null,
    infrastructure: true,
  })),
);

const defaultAppearance: PublicCityAppearance = {
  skyColor: "#14294a",
  fogColor: "#193357",
  accentColor: "#00d4ff",
  ambientIntensity: 0.96,
  landmarkTitle: "IMPERIIAL.TECH — STARTUP HUB CITY",
  welcomeBanner: "A Virtual Business Metropolis — Click any district or startup building to explore",
};

function asTemplateKey(key: string): CityBuildingTemplate {
  return templates.includes(key as CityBuildingTemplate) ? (key as CityBuildingTemplate) : "corporate-midrise";
}

export function createStartupCitySceneData(
  startups: readonly PublicStartup[],
  snapshot?: PublicCitySnapshot,
): StartupCitySceneData {
  if (snapshot && snapshot.source === "database") {
    const districts: StartupCityDistrictLayout[] = snapshot.districts.map((district) => ({
      slug: district.slug,
      name: district.name,
      industry: district.industry,
      description: district.description,
      symbol: district.symbol,
      accent: district.accent,
      color: district.color,
      center: [district.centerX, district.centerZ],
      size: [district.width, district.depth],
    }));

    const dbBuildings: StartupCityBuilding[] = snapshot.buildings.map((building) => ({
      id: building.id,
      districtSlug: building.districtSlug,
      position: [building.posX, 0, building.posZ],
      rotation: building.rotation,
      scale: [1, 1, 1],
      template: asTemplateKey(building.templateKey),
      color: building.color,
      startupId: building.startupId,
      startup: building.startup,
      infrastructure: building.startupId === null,
      nameboardText: building.nameboardText,
      logoUrl: building.logoUrl,
      modelUrl: building.modelUrl,
      dimensions: {
        width: building.width,
        depth: building.depth,
        height: building.height,
        floors: building.floors,
      },
    }));

    // Keep architectural skyline templates visible on districts that do not yet have placed buildings.
    const occupiedPlotDistricts = new Set(dbBuildings.map((b) => b.districtSlug));
    const fallbackStructures = districts.flatMap((district) =>
      occupiedPlotDistricts.has(district.slug)
        ? []
        : blockLayout.map((building, index) => ({
            id: `city-${district.slug}-structure-${index + 1}`,
            districtSlug: district.slug,
            position: [district.center[0] + building.offset[0], 0, district.center[1] + building.offset[1]] as const,
            rotation: index % 2 ? Math.PI * 0.5 : 0,
            scale: building.scale,
            template: building.template,
            color: district.color,
            startupId: null,
            startup: null,
            infrastructure: true,
          })),
    );

    return {
      districts,
      roads: snapshot.roads,
      plots: snapshot.plots,
      buildings: [...fallbackStructures, ...dbBuildings],
      appearance: snapshot.appearance,
    };
  }

  const allocated: StartupCityBuilding[] = startups.flatMap((startup) => {
    if (!startup.cityBuilding) return [];
    return [{
      ...startup.cityBuilding,
      districtSlug: startup.districtSlug,
      startupId: startup.id,
      startup,
      infrastructure: false,
    }];
  });

  return {
    districts: STARTUP_CITY_DISTRICTS,
    roads: snapshot?.roads ?? [],
    plots: snapshot?.plots ?? [],
    buildings: [...STARTUP_CITY_INFRASTRUCTURE, ...allocated],
    appearance: snapshot?.appearance ?? defaultAppearance,
  };
}

export const STARTUP_CITY_BUILDING_TEMPLATES = templates;

export function isSupportedModelUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("/")) return false;
  return trimmed.includes(".glb") || trimmed.includes(".gltf");
}
