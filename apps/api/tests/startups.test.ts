import assert from "node:assert/strict";
import test from "node:test";
import app from "../src/index";
import { filterStartupRecords, getStartupDirectory, startupDirectoryQuerySchema, startupDiscoveryRoutes } from "../src/routes/startups";

test("discovery query parses supported filters and defaults", () => {
  const parsed = startupDirectoryQuerySchema.parse({
    q: "  product  ",
    industry: "Technology",
    district: "technology",
    verification: "verified",
    sort: "name",
    page: "2",
    pageSize: "24",
  });

  assert.equal(parsed.q, "product");
  assert.equal(parsed.page, 2);
  assert.equal(parsed.pageSize, 24);
  assert.equal(parsed.sort, "name");

  const defaults = startupDirectoryQuerySchema.parse({});
  assert.equal(defaults.page, 1);
  assert.equal(defaults.pageSize, 12);
  assert.equal(defaults.sort, "latest");
});

test("discovery query rejects unsupported filters and unbounded pagination", () => {
  assert.equal(startupDirectoryQuerySchema.safeParse({ industry: "Unlisted" }).success, false);
  assert.equal(startupDirectoryQuerySchema.safeParse({ district: "unknown-district" }).success, false);
  assert.equal(startupDirectoryQuerySchema.safeParse({ page: "0" }).success, false);
  assert.equal(startupDirectoryQuerySchema.safeParse({ pageSize: "200" }).success, false);
  assert.equal(startupDirectoryQuerySchema.safeParse({ q: "x".repeat(101) }).success, false);
});

test("directory search, industry, district, verification, sorting and pagination work", () => {
  const records = [
    { id: "2", slug: "blue-orbit", name: "Blue Orbit", tagline: "Tools for learning teams", industry: "Education" as const, districtSlug: "education" as const, verified: false, logoUrl: null, websiteUrl: null, publishedAt: "2026-02-01T00:00:00.000Z" },
    { id: "1", slug: "northstar", name: "Northstar", tagline: "Digital tools for growing teams", industry: "Technology" as const, districtSlug: "technology" as const, verified: true, logoUrl: null, websiteUrl: null, publishedAt: "2026-03-01T00:00:00.000Z" },
    { id: "3", slug: "amber-finance", name: "Amber Finance", tagline: "Clear tools for finance", industry: "Finance" as const, districtSlug: "finance" as const, verified: true, logoUrl: null, websiteUrl: null, publishedAt: "2026-01-01T00:00:00.000Z" },
  ];

  const filtered = filterStartupRecords(records, { q: "learning", industry: "Education", district: "education", verification: "not-verified" });
  assert.deepEqual(filtered.items.map((entry) => entry.slug), ["blue-orbit"]);
  assert.equal(filtered.total, 1);

  const alphabetical = filterStartupRecords(records, { sort: "name", page: 1, pageSize: 2 });
  assert.deepEqual(alphabetical.items.map((entry) => entry.name), ["Amber Finance", "Blue Orbit"]);
  assert.equal(alphabetical.totalPages, 2);

  const latestPage = filterStartupRecords(records, { sort: "latest", page: 2, pageSize: 1 });
  assert.deepEqual(latestPage.items.map((entry) => entry.name), ["Blue Orbit"]);
});

test("directory returns honest zero counts until published startups exist", () => {
  const data = getStartupDirectory({ district: "technology", page: 3 });

  assert.equal(data.status, "awaiting-approved-startups");
  assert.equal(data.total, 0);
  assert.equal(data.totalPages, 0);
  assert.deepEqual(data.items, []);
  assert.equal(data.districts.length, 6);
  assert.ok(data.districts.every((district) => district.startupCount === 0));
});

test("public discovery endpoints expose districts and a published-only empty directory", async () => {
  const directoryResponse = await startupDiscoveryRoutes.request("/?district=technology&sort=name");
  const directoryBody = await directoryResponse.json() as { success: boolean; data: { status: string; items: unknown[]; districts: { startupCount: number }[] } };
  assert.equal(directoryResponse.status, 200);
  assert.equal(directoryBody.success, true);
  assert.equal(directoryBody.data.status, "awaiting-approved-startups");
  assert.deepEqual(directoryBody.data.items, []);
  assert.ok(directoryBody.data.districts.every((district) => district.startupCount === 0));

  const districtsResponse = await startupDiscoveryRoutes.request("/districts");
  const districtsBody = await districtsResponse.json() as { success: boolean; data: { slug: string; startupCount: number }[] };
  assert.equal(districtsResponse.status, 200);
  assert.equal(districtsBody.data.length, 6);
  assert.ok(districtsBody.data.every((district) => district.startupCount === 0));

  const invalidQuery = await startupDiscoveryRoutes.request("/?industry=unlisted");
  assert.equal(invalidQuery.status, 400);

  const privateProfile = await startupDiscoveryRoutes.request("/owner-email");
  assert.equal(privateProfile.status, 404);
});

test("API mounts startup discovery on the public versioned route", async () => {
  const response = await app.request(
    "http://localhost/api/v1/public/startups?industry=Technology",
    {},
    { PUBLIC_WEB_ORIGIN: "http://localhost:3000" },
  );

  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /s-maxage=30/);
  const body = await response.json() as { success: boolean; data: { total: number; items: unknown[] } };
  assert.equal(body.success, true);
  assert.equal(body.data.total, 0);
  assert.deepEqual(body.data.items, []);
});
