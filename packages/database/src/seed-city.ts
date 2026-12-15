import { STARTUP_DISTRICTS } from "@imperiial/types";
import { eq } from "drizzle-orm";
import type { Database } from "./index";
import {
  cityBuildingTemplates,
  cityDistricts,
  cityPlots,
  cityRoads,
} from "./schema";

const districtPositions: Record<string, { x: number; z: number; color: string }> = {
  technology: { x: -42, z: -21, color: "#3ca8e6" },
  finance: { x: 0, z: -21, color: "#46d2e3" },
  commerce: { x: 42, z: -21, color: "#a57af0" },
  health: { x: -42, z: 21, color: "#5bd5a1" },
  education: { x: 0, z: 21, color: "#e4b762" },
  innovation: { x: 42, z: 21, color: "#eb80ba" },
};

const defaultTemplates = [
  { key: "startup-office", name: "Small Startup Office", category: "Starter", width: 7, depth: 7, height: 7, floors: 3, defaultColor: "#3ca8e6" },
  { key: "corporate-midrise", name: "Medium Corporate Building", category: "Corporate", width: 9, depth: 8, height: 15, floors: 7, defaultColor: "#46d2e3" },
  { key: "glass-skyscraper", name: "Tall Glass Skyscraper", category: "Tower", width: 9, depth: 9, height: 29, floors: 14, defaultColor: "#63b3ed" },
  { key: "premium-hq", name: "Premium Headquarters", category: "Flagship", width: 12, depth: 10, height: 21, floors: 10, defaultColor: "#5bd5a1" },
  { key: "innovation-campus", name: "Innovation Campus", category: "Campus", width: 14, depth: 10, height: 9, floors: 4, defaultColor: "#eb80ba" },
] as const;

const defaultRoads = [
  { slug: "innovation-avenue", name: "Innovation Avenue", displayName: "Innovation Avenue", districtSlug: null, roadType: "avenue", posX: 0, posZ: 0, width: 6.4, length: 130, rotation: 0 },
  { slug: "technology-way", name: "Technology Way", displayName: "Technology Way", districtSlug: "technology", roadType: "way", posX: -21, posZ: 0, width: 6.2, length: 84, rotation: Math.PI / 2 },
  { slug: "commerce-boulevard", name: "Commerce Boulevard", displayName: "Commerce Boulevard", districtSlug: "commerce", roadType: "boulevard", posX: 21, posZ: 0, width: 6.2, length: 84, rotation: Math.PI / 2 },
] as const;

/** Idempotently seeds the initial 6 districts, named roads, starter plots, and 5 system building templates. */
export async function seedCityDefaults(database: Database): Promise<void> {
  await database.insert(cityDistricts).values(
    STARTUP_DISTRICTS.map((district, index) => {
      const layout = districtPositions[district.slug] ?? { x: 0, z: 0, color: "#3ca8e6" };
      return {
        slug: district.slug,
        name: district.name,
        industry: district.industry,
        description: district.description,
        symbol: district.symbol,
        accent: district.accent,
        color: layout.color,
        centerX: layout.x,
        centerZ: layout.z,
        width: 38,
        depth: 34,
        position: index,
        isActive: true,
      };
    }),
  ).onConflictDoNothing({ target: cityDistricts.slug });

  await database.insert(cityBuildingTemplates).values(
    defaultTemplates.map((template) => ({
      ...template,
      facadeConfig: { style: "modern-glass" },
      isSystem: true,
      isActive: true,
    })),
  ).onConflictDoNothing({ target: cityBuildingTemplates.key });

  const districts = await database.select({
    id: cityDistricts.id,
    slug: cityDistricts.slug,
    centerX: cityDistricts.centerX,
    centerZ: cityDistricts.centerZ,
  }).from(cityDistricts);
  const districtBySlug = new Map(districts.map((district) => [district.slug, district]));

  await database.insert(cityRoads).values(
    defaultRoads.map((road, index) => ({
      slug: road.slug,
      name: road.name,
      displayName: road.displayName,
      districtId: road.districtSlug ? districtBySlug.get(road.districtSlug)?.id ?? null : null,
      roadType: road.roadType,
      posX: road.posX,
      posZ: road.posZ,
      width: road.width,
      length: road.length,
      rotation: road.rotation,
      position: index,
      isActive: true,
    })),
  ).onConflictDoNothing({ target: cityRoads.slug });

  const [mainRoad] = await database.select({ id: cityRoads.id })
    .from(cityRoads)
    .where(eq(cityRoads.slug, "innovation-avenue"))
    .limit(1);

  const plotOffsets = [
    { suffix: "A", dx: -11, dz: -8, width: 10, depth: 10 },
    { suffix: "B", dx: 11, dz: -8, width: 10, depth: 10 },
    { suffix: "C", dx: -11, dz: 9, width: 12, depth: 10 },
    { suffix: "D", dx: 11, dz: 9, width: 12, depth: 10 },
  ];

  const starterPlots = districts.flatMap((district) =>
    plotOffsets.map((slot) => ({
      plotNumber: `${district.slug.slice(0, 3).toUpperCase()}-${slot.suffix}`,
      districtId: district.id,
      roadId: mainRoad?.id ?? null,
      posX: district.centerX + slot.dx,
      posZ: district.centerZ + slot.dz,
      width: slot.width,
      depth: slot.depth,
      area: slot.width * slot.depth,
      rotation: 0,
      status: "AVAILABLE" as const,
    })),
  );

  if (starterPlots.length > 0) {
    await database.insert(cityPlots).values(starterPlots).onConflictDoNothing({ target: cityPlots.plotNumber });
  }
}
