import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  cityBuildings,
  cityBuildingTemplates,
  cityDistricts,
  cityPlots,
  cityRoads,
  mediaAssets,
  startups,
  websiteSettings,
} from "@imperiial/database";
import {
  STARTUP_DISTRICTS,
  STARTUP_INDUSTRIES,
  type CityBuildingTemplate,
  type PublicCityAppearance,
  type PublicCityBuilding,
  type PublicCityDistrict,
  type PublicCityPlot,
  type PublicCityRoad,
  type PublicCitySnapshot,
  type PublicBuildingTemplate,
  type PublicStartup,
  type PublicStartupProfile,
  type RoadType,
  type StartupDirectoryData,
  type StartupDirectoryQuery,
  type StartupDistrictSlug,
} from "@imperiial/types";
import type { ApiEnv } from "../env";
import { getDatabase } from "../lib/admin-access";

const districtSlugs = STARTUP_DISTRICTS.map((district) => district.slug) as [StartupDistrictSlug, ...StartupDistrictSlug[]];

export function createStartupDirectoryQuerySchema(allowedDistricts: readonly string[] = districtSlugs) {
  return z.object({
    q: z.string().trim().max(100).optional(),
    industry: z.enum(STARTUP_INDUSTRIES).optional(),
    district: z.string().trim().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    verification: z.enum(["all", "verified", "not-verified"]).default("all"),
    sort: z.enum(["name", "latest"]).default("latest"),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(12),
  }).strict().superRefine((value, ctx) => {
    if (value.district && !allowedDistricts.includes(value.district)) {
      ctx.addIssue({ code: "custom", message: "Unsupported district filter." });
    }
  });
}

export const startupDirectoryQuerySchema = createStartupDirectoryQuerySchema(districtSlugs);

// Fallback empty list when DATABASE_URL is unavailable.
const publishedStartups: PublicStartupProfile[] = [];

const defaultDistrictCoords: Record<string, { x: number; z: number; color: string }> = {
  technology: { x: -42, z: -21, color: "#3ca8e6" },
  finance: { x: 0, z: -21, color: "#46d2e3" },
  commerce: { x: 42, z: -21, color: "#a57af0" },
  health: { x: -42, z: 21, color: "#5bd5a1" },
  education: { x: 0, z: 21, color: "#e4b762" },
  innovation: { x: 42, z: 21, color: "#eb80ba" },
};

const defaultAppearance: PublicCityAppearance = {
  skyColor: "#08131f",
  fogColor: "#08131f",
  accentColor: "#34a7dc",
  ambientIntensity: 0.72,
  landmarkTitle: "IMPERIIAL STARTUP CITY",
  welcomeBanner: "Live city infrastructure",
};

export function fallbackCitySnapshot(): PublicCitySnapshot {
  return {
    source: "fallback",
    districts: STARTUP_DISTRICTS.map((district, index) => {
      const coords = defaultDistrictCoords[district.slug] ?? { x: 0, z: 0, color: "#3ca8e6" };
      return {
        id: district.slug,
        slug: district.slug,
        name: district.name,
        industry: district.industry,
        description: district.description,
        symbol: district.symbol,
        accent: district.accent,
        color: coords.color,
        imageUrl: null,
        centerX: coords.x,
        centerZ: coords.z,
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
    templates: [
      { id: "startup-office", key: "startup-office", name: "Small Startup Office", category: "Starter", width: 7, depth: 7, height: 7, floors: 3, defaultColor: "#3ca8e6", modelUrl: null, previewUrl: null },
      { id: "corporate-midrise", key: "corporate-midrise", name: "Medium Corporate Building", category: "Corporate", width: 9, depth: 8, height: 15, floors: 7, defaultColor: "#46d2e3", modelUrl: null, previewUrl: null },
      { id: "glass-skyscraper", key: "glass-skyscraper", name: "Tall Glass Skyscraper", category: "Tower", width: 9, depth: 9, height: 29, floors: 14, defaultColor: "#63b3ed", modelUrl: null, previewUrl: null },
      { id: "premium-hq", key: "premium-hq", name: "Premium Headquarters", category: "Flagship", width: 12, depth: 10, height: 21, floors: 10, defaultColor: "#5bd5a1", modelUrl: null, previewUrl: null },
      { id: "innovation-campus", key: "innovation-campus", name: "Innovation Campus", category: "Campus", width: 14, depth: 10, height: 9, floors: 4, defaultColor: "#eb80ba", modelUrl: null, previewUrl: null },
    ],
    buildings: [],
    appearance: defaultAppearance,
  };
}

export function filterStartupRecords(records: readonly PublicStartup[], query: StartupDirectoryQuery = {}) {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 12;
  const search = query.q?.trim().toLocaleLowerCase();
  const filtered = records.filter((startup) => {
    if (search && !`${startup.name} ${startup.tagline} ${startup.industry}`.toLocaleLowerCase().includes(search)) return false;
    if (query.industry && startup.industry !== query.industry) return false;
    if (query.district && startup.districtSlug !== query.district) return false;
    if (query.verification === "verified" && !startup.verified) return false;
    if (query.verification === "not-verified" && startup.verified) return false;
    return true;
  });

  filtered.sort((left, right) => query.sort === "name"
    ? left.name.localeCompare(right.name)
    : right.publishedAt.localeCompare(left.publishedAt));

  const totalPages = Math.ceil(filtered.length / pageSize);
  return {
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    total: filtered.length,
    page,
    pageSize,
    totalPages,
  };
}

export function getStartupDirectory(query: StartupDirectoryQuery = {}): StartupDirectoryData {
  const listing = filterStartupRecords(publishedStartups, query);
  return {
    status: publishedStartups.length ? "ready" : "awaiting-approved-startups",
    ...listing,
    districts: STARTUP_DISTRICTS.map((district) => ({
      ...district,
      startupCount: publishedStartups.filter((startup) => startup.districtSlug === district.slug).length,
    })),
  };
}

function asCityTemplateKey(key: string): CityBuildingTemplate {
  const known: CityBuildingTemplate[] = ["startup-office", "corporate-midrise", "glass-skyscraper", "premium-hq", "innovation-campus"];
  return known.includes(key as CityBuildingTemplate) ? (key as CityBuildingTemplate) : "corporate-midrise";
}

async function loadDatabasePublicData(databaseUrl: string): Promise<{
  startups: PublicStartupProfile[];
  city: PublicCitySnapshot;
} | null> {
  try {
    const database = getDatabase({ DATABASE_URL: databaseUrl });
    const [districtRows, roadRows, plotRows, templateRows, buildingRows, startupRows, mediaRows, appearanceRows] = await Promise.all([
      database.select().from(cityDistricts).where(and(eq(cityDistricts.isActive, true), isNull(cityDistricts.deletedAt))).orderBy(cityDistricts.position, cityDistricts.name),
      database.select().from(cityRoads).where(and(eq(cityRoads.isActive, true), isNull(cityRoads.deletedAt))).orderBy(cityRoads.position, cityRoads.name),
      database.select().from(cityPlots).where(isNull(cityPlots.deletedAt)).orderBy(cityPlots.plotNumber),
      database.select().from(cityBuildingTemplates).where(and(eq(cityBuildingTemplates.isActive, true), isNull(cityBuildingTemplates.deletedAt))),
      database.select().from(cityBuildings).where(and(eq(cityBuildings.isPublished, true), isNull(cityBuildings.deletedAt))),
      database.select().from(startups).where(and(
        eq(startups.applicationStatus, "APPROVED"),
        eq(startups.isPublished, true),
        isNull(startups.deletedAt),
      )),
      database.select({ id: mediaAssets.id, publicUrl: mediaAssets.publicUrl }).from(mediaAssets).where(and(eq(mediaAssets.isUploaded, true), isNull(mediaAssets.deletedAt))),
      database.select().from(websiteSettings).where(eq(websiteSettings.key, "city_appearance")).limit(1),
    ]);

    if (!districtRows.length && !startupRows.length) return null;

    const mediaMap = new Map(mediaRows.map((row) => [row.id, row.publicUrl]));
    const districtById = new Map(districtRows.map((row) => [row.id, row]));
    const roadById = new Map(roadRows.map((row) => [row.id, row]));
    const templateById = new Map(templateRows.map((row) => [row.id, row]));
    const plotByStartupId = new Map(plotRows.filter((plot) => plot.assignedStartupId).map((plot) => [plot.assignedStartupId!, plot]));
    const buildingByStartupId = new Map(buildingRows.filter((building) => building.startupId).map((building) => [building.startupId!, building]));

    const publicStartups: PublicStartupProfile[] = startupRows.map((row) => {
      const plot = plotByStartupId.get(row.id);
      const district = plot ? districtById.get(plot.districtId) : districtRows.find((entry) => entry.slug === row.requestedDistrictSlug || entry.industry.toLowerCase() === row.industry.toLowerCase());
      const road = plot?.roadId ? roadById.get(plot.roadId) : undefined;
      const building = buildingByStartupId.get(row.id);
      const template = building ? templateById.get(building.templateId) : undefined;

      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        tagline: row.tagline,
        description: row.description,
        industry: row.industry,
        districtSlug: district?.slug ?? row.requestedDistrictSlug ?? "technology",
        districtName: district?.name ?? null,
        roadName: road?.displayName ?? null,
        plotNumber: plot?.plotNumber ?? null,
        foundedYear: row.foundedYear,
        founderInfo: row.founderInfo || null,
        teamInfo: row.teamInfo || null,
        productsServices: row.productsServices,
        socialLinks: row.socialLinks,
        verified: row.verified,
        logoUrl: row.logoMediaId ? mediaMap.get(row.logoMediaId) ?? null : null,
        coverUrl: row.coverMediaId ? mediaMap.get(row.coverMediaId) ?? null : null,
        websiteUrl: row.websiteUrl ?? null,
        publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
        cityBuilding: building && plot ? {
          id: building.id,
          position: [plot.posX, 0, plot.posZ],
          rotation: plot.rotation,
          scale: [1, 1, 1],
          template: asCityTemplateKey(template?.key ?? "corporate-midrise"),
          color: building.customColor ?? template?.defaultColor ?? "#3ca8e6",
        } : null,
      };
    });

    const publicStartupById = new Map(publicStartups.map((item) => [item.id, item]));

    const districts: PublicCityDistrict[] = districtRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      industry: row.industry,
      description: row.description,
      symbol: row.symbol,
      accent: row.accent,
      color: row.color,
      imageUrl: row.imageMediaId ? mediaMap.get(row.imageMediaId) ?? null : null,
      centerX: row.centerX,
      centerZ: row.centerZ,
      width: row.width,
      depth: row.depth,
      position: row.position,
      startupCount: publicStartups.filter((startup) => startup.districtSlug === row.slug).length,
    }));

    const roads: PublicCityRoad[] = roadRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      displayName: row.displayName,
      districtId: row.districtId,
      districtSlug: row.districtId ? districtById.get(row.districtId)?.slug ?? null : null,
      roadType: (["avenue", "boulevard", "street", "way", "parkway"].includes(row.roadType) ? row.roadType : "avenue") as RoadType,
      posX: row.posX,
      posZ: row.posZ,
      width: row.width,
      length: row.length,
      rotation: row.rotation,
    }));

    const templates: PublicBuildingTemplate[] = templateRows.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      category: row.category,
      width: row.width,
      depth: row.depth,
      height: row.height,
      floors: row.floors,
      defaultColor: row.defaultColor,
      modelUrl: row.modelMediaId ? mediaMap.get(row.modelMediaId) ?? null : null,
      previewUrl: row.previewMediaId ? mediaMap.get(row.previewMediaId) ?? null : null,
    }));

    const plots: PublicCityPlot[] = plotRows
      .filter((plot) => plot.status !== "INACTIVE")
      .map((plot) => {
        const district = districtById.get(plot.districtId);
        const road = plot.roadId ? roadById.get(plot.roadId) : undefined;
        return {
          id: plot.id,
          plotNumber: plot.plotNumber,
          districtId: plot.districtId,
          districtSlug: district?.slug ?? "technology",
          roadId: plot.roadId,
          roadName: road?.displayName ?? null,
          posX: plot.posX,
          posZ: plot.posZ,
          width: plot.width,
          depth: plot.depth,
          area: plot.area,
          rotation: plot.rotation,
          status: plot.status,
          assignedStartupId: plot.assignedStartupId && publicStartupById.has(plot.assignedStartupId) ? plot.assignedStartupId : null,
        };
      });

    const plotById = new Map(plots.map((plot) => [plot.id, plot]));
    const buildings: PublicCityBuilding[] = buildingRows.flatMap((row) => {
      const plot = plotById.get(row.plotId);
      const template = templateById.get(row.templateId);
      if (!plot || !template) return [];
      const startup = row.startupId ? publicStartupById.get(row.startupId) ?? null : null;
      return [{
        id: row.id,
        plotId: plot.id,
        plotNumber: plot.plotNumber,
        districtSlug: plot.districtSlug,
        startupId: startup?.id ?? null,
        templateKey: template.key,
        width: template.width,
        depth: template.depth,
        height: template.height,
        floors: template.floors,
        modelUrl: template.modelMediaId ? mediaMap.get(template.modelMediaId) ?? null : null,
        posX: plot.posX,
        posZ: plot.posZ,
        rotation: plot.rotation,
        color: row.customColor ?? template.defaultColor,
        nameboardText: row.nameboardText || startup?.name || template.name,
        logoUrl: (row.logoMediaId ? mediaMap.get(row.logoMediaId) : null) ?? startup?.logoUrl ?? null,
        startup,
      }];
    });

    const publishedAppearance = appearanceRows[0]?.publishedValue ?? {};
    const appearance: PublicCityAppearance = {
      skyColor: typeof publishedAppearance.skyColor === "string" ? publishedAppearance.skyColor : defaultAppearance.skyColor,
      fogColor: typeof publishedAppearance.fogColor === "string" ? publishedAppearance.fogColor : defaultAppearance.fogColor,
      accentColor: typeof publishedAppearance.accentColor === "string" ? publishedAppearance.accentColor : defaultAppearance.accentColor,
      ambientIntensity: typeof publishedAppearance.ambientIntensity === "number" ? publishedAppearance.ambientIntensity : defaultAppearance.ambientIntensity,
      landmarkTitle: typeof publishedAppearance.landmarkTitle === "string" ? publishedAppearance.landmarkTitle : defaultAppearance.landmarkTitle,
      welcomeBanner: typeof publishedAppearance.welcomeBanner === "string" ? publishedAppearance.welcomeBanner : defaultAppearance.welcomeBanner,
    };

    return {
      startups: publicStartups,
      city: {
        source: "database",
        districts,
        roads,
        plots,
        templates,
        buildings,
        appearance,
      },
    };
  } catch {
    return null;
  }
}

export type StartupDiscoveryDeps = {
  loadDbData?: ((databaseUrl: string) => Promise<{ startups: PublicStartupProfile[]; city: PublicCitySnapshot } | null>) | undefined;
};

export function createStartupDiscoveryRoutes(deps: StartupDiscoveryDeps = {}) {
  const routes = new Hono<ApiEnv>();
  const loadData = deps.loadDbData ?? loadDatabasePublicData;

  routes.get("/", async (context) => {
    const live = context.env?.DATABASE_URL ? await loadData(context.env.DATABASE_URL) : null;
    const allowedDistricts = live?.city.districts.length
      ? live.city.districts.map((district) => district.slug)
      : districtSlugs;
    const parsed = createStartupDirectoryQuerySchema(allowedDistricts).safeParse(context.req.query());
    if (!parsed.success) {
      return context.json({
        success: false as const,
        error: { code: "INVALID_QUERY", message: "One or more discovery filters are invalid." },
      }, 400);
    }

    const query: StartupDirectoryQuery = {
      ...(parsed.data.q === undefined ? {} : { q: parsed.data.q }),
      ...(parsed.data.industry === undefined ? {} : { industry: parsed.data.industry }),
      ...(parsed.data.district === undefined ? {} : { district: parsed.data.district }),
      verification: parsed.data.verification,
      sort: parsed.data.sort,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    };

    if (!live) {
      return context.json({ success: true as const, data: getStartupDirectory(query), message: "Startup directory loaded." });
    }

    const listing = filterStartupRecords(live.startups, query);
    const districts = live.city.districts.map((district) => ({
      slug: district.slug,
      name: district.name,
      industry: district.industry,
      description: district.description,
      symbol: district.symbol,
      accent: district.accent,
      startupCount: district.startupCount,
    }));

    return context.json({
      success: true as const,
      data: {
        status: live.startups.length ? "ready" : "awaiting-approved-startups",
        ...listing,
        districts: districts.length ? districts : getStartupDirectory(query).districts,
      } satisfies StartupDirectoryData,
      message: "Startup directory loaded.",
    });
  });

  routes.get("/districts", async (context) => {
    const live = context.env?.DATABASE_URL ? await loadData(context.env.DATABASE_URL) : null;
    if (!live) {
      return context.json({ success: true as const, data: getStartupDirectory().districts, message: "Startup districts loaded." });
    }
    return context.json({ success: true as const, data: live.city.districts, message: "Startup districts loaded." });
  });

  routes.get("/districts/:slug", async (context) => {
    const slug = z.string().trim().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).safeParse(context.req.param("slug"));
    if (!slug.success) {
      return context.json({ success: false as const, error: { code: "INVALID_SLUG", message: "Invalid district path." } }, 400);
    }
    const live = context.env?.DATABASE_URL ? await loadData(context.env.DATABASE_URL) : null;
    const districts = live ? live.city.districts : fallbackCitySnapshot().districts;
    const district = districts.find((entry) => entry.slug === slug.data);
    if (!district) {
      return context.json({ success: false as const, error: { code: "DISTRICT_NOT_FOUND", message: "This district does not exist or is inactive." } }, 404);
    }
    return context.json({ success: true as const, data: district, message: "District loaded." });
  });

  routes.get("/city", async (context) => {
    const live = context.env?.DATABASE_URL ? await loadData(context.env.DATABASE_URL) : null;
    return context.json({
      success: true as const,
      data: live ? live.city : fallbackCitySnapshot(),
      message: "Startup city loaded.",
    });
  });

  routes.get("/:slug", async (context) => {
    const slug = z.string().trim().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).safeParse(context.req.param("slug"));
    if (!slug.success) {
      return context.json({ success: false as const, error: { code: "INVALID_SLUG", message: "The startup profile path is invalid." } }, 400);
    }

    const live = context.env?.DATABASE_URL ? await loadData(context.env.DATABASE_URL) : null;
    const pool = live ? live.startups : publishedStartups;
    const startup = pool.find((entry) => entry.slug === slug.data);
    if (!startup) {
      return context.json({ success: false as const, error: { code: "STARTUP_NOT_FOUND", message: "This public startup profile is not available." } }, 404);
    }

    return context.json({ success: true as const, data: startup, message: "Startup profile loaded." });
  });

  return routes;
}

export const startupDiscoveryRoutes = createStartupDiscoveryRoutes();
