export const STARTUP_INDUSTRIES = [
  "Technology",
  "Finance",
  "Commerce",
  "Health",
  "Education",
  "Innovation",
] as const;

export type StartupIndustry = (typeof STARTUP_INDUSTRIES)[number];
export type StartupVerificationFilter = "all" | "verified" | "not-verified";

export const STARTUP_DISTRICTS = [
  {
    slug: "technology",
    name: "Technology District",
    industry: "Technology",
    description: "Software, digital products and emerging technology.",
    symbol: "01",
    accent: "blue",
  },
  {
    slug: "finance",
    name: "Finance District",
    industry: "Finance",
    description: "Financial services, payments and tools for business.",
    symbol: "02",
    accent: "cyan",
  },
  {
    slug: "commerce",
    name: "Commerce District",
    industry: "Commerce",
    description: "Retail, marketplaces and the future of commerce.",
    symbol: "03",
    accent: "violet",
  },
  {
    slug: "health",
    name: "Health District",
    industry: "Health",
    description: "Health services and technology designed around people.",
    symbol: "04",
    accent: "green",
  },
  {
    slug: "education",
    name: "Education District",
    industry: "Education",
    description: "Learning experiences, education and new skills.",
    symbol: "05",
    accent: "amber",
  },
  {
    slug: "innovation",
    name: "Innovation District",
    industry: "Innovation",
    description: "Ideas and ventures working across disciplines.",
    symbol: "06",
    accent: "pink",
  },
] as const;

export type StartupDistrictSlug = (typeof STARTUP_DISTRICTS)[number]["slug"];

export type StartupDistrict = {
  slug: string;
  name: string;
  industry: string;
  description: string;
  symbol: string;
  accent: string;
  startupCount: number;
};

export type CityPosition = readonly [number, number, number];
export type CityScale = readonly [number, number, number];
export type CityBuildingTemplate = "startup-office" | "corporate-midrise" | "glass-skyscraper" | "premium-hq" | "innovation-campus";

/** A public, editable placement shared by the city renderer and future city tooling. */
export type StartupCityBuildingPlacement = {
  id: string;
  position: CityPosition;
  rotation: number;
  scale: CityScale;
  template: CityBuildingTemplate;
  color?: string;
};

/** Public fields only. Owner, contact and application data must never be added here. */
export type PublicStartup = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  industry: StartupIndustry | string;
  districtSlug: StartupDistrictSlug | string;
  districtName?: string | null;
  roadName?: string | null;
  plotNumber?: string | null;
  verified: boolean;
  logoUrl: string | null;
  coverUrl?: string | null;
  websiteUrl: string | null;
  publishedAt: string;
  cityBuilding?: StartupCityBuildingPlacement | null;
};

export type StartupDirectoryQuery = {
  q?: string;
  industry?: StartupIndustry | string;
  district?: StartupDistrictSlug | string;
  verification?: StartupVerificationFilter;
  sort?: "name" | "latest";
  page?: number;
  pageSize?: number;
};

export type StartupDirectoryData = {
  status: "ready" | "awaiting-approved-startups";
  items: PublicStartup[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  districts: StartupDistrict[];
};

export type PublicStartupProfile = PublicStartup & {
  description: string;
  foundedYear?: number | null;
  founderInfo?: string | null;
  teamInfo?: string | null;
  productsServices?: string[];
  socialLinks?: Array<{ label: string; href: string }>;
};

export type PlotStatus = "AVAILABLE" | "RESERVED" | "PENDING_APPROVAL" | "OCCUPIED" | "INACTIVE";
export type StartupApplicationStatus = "PENDING" | "INFO_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type RoadType = "avenue" | "boulevard" | "street" | "way" | "parkway";

export type PublicCityDistrict = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  description: string;
  symbol: string;
  accent: string;
  color: string;
  imageUrl: string | null;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  position: number;
  startupCount: number;
};

export type PublicCityRoad = {
  id: string;
  slug: string;
  name: string;
  displayName: string;
  districtId: string | null;
  districtSlug: string | null;
  roadType: RoadType;
  posX: number;
  posZ: number;
  width: number;
  length: number;
  rotation: number;
};

export type PublicBuildingTemplate = {
  id: string;
  key: string;
  name: string;
  category: string;
  width: number;
  depth: number;
  height: number;
  floors: number;
  defaultColor: string;
  modelUrl: string | null;
  previewUrl: string | null;
};

export type PublicCityPlot = {
  id: string;
  plotNumber: string;
  districtId: string;
  districtSlug: string;
  roadId: string | null;
  roadName: string | null;
  posX: number;
  posZ: number;
  width: number;
  depth: number;
  area: number;
  rotation: number;
  status: PlotStatus;
  assignedStartupId: string | null;
};

export type PublicCityBuilding = {
  id: string;
  plotId: string;
  plotNumber: string;
  districtSlug: string;
  startupId: string | null;
  templateKey: string;
  width: number;
  depth: number;
  height: number;
  floors: number;
  modelUrl: string | null;
  posX: number;
  posZ: number;
  rotation: number;
  color: string;
  nameboardText: string;
  logoUrl: string | null;
  startup: PublicStartup | null;
};

export type PublicCityAppearance = {
  skyColor: string;
  fogColor: string;
  accentColor: string;
  ambientIntensity: number;
  landmarkTitle: string;
  welcomeBanner: string;
};

export type PublicCitySnapshot = {
  source: "database" | "fallback";
  districts: PublicCityDistrict[];
  roads: PublicCityRoad[];
  plots: PublicCityPlot[];
  templates: PublicBuildingTemplate[];
  buildings: PublicCityBuilding[];
  appearance: PublicCityAppearance;
};
