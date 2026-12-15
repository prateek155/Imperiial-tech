import assert from "node:assert/strict";
import test from "node:test";
import { getTableName, type Table } from "drizzle-orm";
import { Hono } from "hono";
import type { Database } from "@imperiial/database";
import type { PublicCitySnapshot, PublicStartupProfile } from "@imperiial/types";
import type { ApiEnv, Bindings } from "../src/env";
import { createAdminAuthRoutes } from "../src/routes/admin-auth";
import { createOwnerPortalRoutes } from "../src/routes/owner-portal";
import { createStartupDiscoveryRoutes } from "../src/routes/startups";
import { checkAuthRateLimit, KvRateLimitStore, type RateLimitStore } from "../src/lib/rate-limit";

function snakeToCamel(value: string): string {
  return value.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

type Predicate =
  | { kind: "eq"; table: string; field: string; value: unknown }
  | { kind: "gt"; table: string; field: string; value: unknown }
  | { kind: "like"; table: string; field: string; value: string }
  | { kind: "isNull"; table: string; field: string };

function extractPredicates(expr: unknown): Predicate[] {
  if (!expr || typeof expr !== "object") return [];
  const chunks = (expr as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) return [];

  const predicates: Predicate[] = [];
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (chunk && typeof chunk === "object" && "queryChunks" in chunk) {
      predicates.push(...extractPredicates(chunk));
      continue;
    }
    if (chunk && typeof chunk === "object" && "name" in chunk && "table" in chunk) {
      const col = chunk as { name: string; table: Table };
      const table = getTableName(col.table);
      const field = snakeToCamel(col.name);
      const opChunk = chunks[i + 1] as { value?: string[] } | undefined;
      const opText = Array.isArray(opChunk?.value) ? opChunk.value.join("").trim() : "";
      const valChunk = chunks[i + 2] as { value?: unknown } | undefined;
      if (opText.includes("is null")) {
        predicates.push({ kind: "isNull", table, field });
      } else if (opText === "=" && valChunk && "value" in valChunk) {
        predicates.push({ kind: "eq", table, field, value: valChunk.value });
      } else if (opText === ">" && valChunk && "value" in valChunk) {
        predicates.push({ kind: "gt", table, field, value: valChunk.value });
      } else if (opText.toLowerCase() === "like" && valChunk && "value" in valChunk) {
        predicates.push({ kind: "like", table, field, value: String(valChunk.value) });
      }
    }
  }
  return predicates;
}

function rowMatchesPredicates(
  row: Record<string, unknown>,
  tableName: string,
  predicates: Predicate[],
): boolean {
  for (const pred of predicates) {
    if (pred.table !== tableName) continue;
    const actual = row[pred.field];
    if (pred.kind === "isNull" && actual !== null && actual !== undefined) return false;
    if (pred.kind === "eq" && actual !== pred.value) return false;
    if (pred.kind === "gt") {
      const a = actual instanceof Date ? actual.getTime() : Number(actual);
      const b = pred.value instanceof Date ? pred.value.getTime() : Number(pred.value);
      if (!(a > b)) return false;
    }
    if (pred.kind === "like") {
      const prefix = pred.value.replace(/%$/, "");
      if (typeof actual !== "string" || !actual.startsWith(prefix)) return false;
    }
  }
  return true;
}

function createInMemoryOwnerDb(initial: {
  allowRegistrations?: boolean;
  districts?: Array<Record<string, unknown>>;
  plots?: Array<Record<string, unknown>>;
  buildings?: Array<Record<string, unknown>>;
  templates?: Array<Record<string, unknown>>;
} = {}) {
  type TableRow = Record<string, unknown>;
  const tables = {
    website_settings: (initial.allowRegistrations === undefined
      ? []
      : [{ id: crypto.randomUUID(), key: "system", publishedValue: { allowOwnerRegistrations: initial.allowRegistrations } }]) as TableRow[],
    startup_owners: [] as TableRow[],
    startup_owner_sessions: [] as TableRow[],
    media_assets: [] as TableRow[],
    startups: [] as TableRow[],
    city_districts: (initial.districts ?? []) as TableRow[],
    city_roads: [] as TableRow[],
    city_plots: (initial.plots ?? []) as TableRow[],
    city_plot_history: [] as TableRow[],
    city_buildings: (initial.buildings ?? []) as TableRow[],
    city_building_templates: (initial.templates ?? []) as TableRow[],
  };

  function getRows(table: Table): TableRow[] {
    const name = getTableName(table);
    const dict = tables as Record<string, TableRow[]>;
    if (!dict[name]) dict[name] = [];
    return dict[name];
  }

  function projectRow(
    primaryTable: string,
    row: Record<string, unknown>,
    joined: Map<string, Record<string, unknown>>,
    selection?: Record<string, { name: string; table: Table }>,
  ) {
    if (!selection) return { ...row };
    const result: Record<string, unknown> = {};
    for (const [alias, col] of Object.entries(selection)) {
      const tbl = getTableName(col.table);
      const key = snakeToCamel(col.name);
      result[alias] = tbl === primaryTable ? row[key] : joined.get(tbl)?.[key];
    }
    return result;
  }

  const db = {
    tables,
    select(selection?: Record<string, { name: string; table: Table }>) {
      let fromTable: Table | null = null;
      let joinTable: Table | null = null;
      let joinExpr: unknown = null;
      let whereExpr: unknown = null;
      let maxRows: number | null = null;

      const execute = async () => {
        if (!fromTable) return [];
        const primaryName = getTableName(fromTable);
        const predicates = extractPredicates(whereExpr);
        const rows = getRows(fromTable);
        const matched: Array<Record<string, unknown>> = [];

        for (const row of rows) {
          if (!rowMatchesPredicates(row, primaryName, predicates)) continue;
          const joined = new Map<string, Record<string, unknown>>();
          if (joinTable) {
            const jName = getTableName(joinTable);
            const jRow = getRows(joinTable).find((candidate) => {
              if (!rowMatchesPredicates(candidate, jName, predicates)) return false;
              if (joinExpr && primaryName === "startup_owner_sessions" && jName === "startup_owners") {
                return candidate.id === row.ownerId;
              }
              return true;
            });
            if (!jRow) continue;
            joined.set(jName, jRow);
          }
          matched.push(projectRow(primaryName, row, joined, selection));
          if (maxRows !== null && matched.length >= maxRows) break;
        }
        return matched;
      };

      const chain = {
        from(table: Table) {
          fromTable = table;
          return chain;
        },
        innerJoin(table: Table, on: unknown) {
          joinTable = table;
          joinExpr = on;
          return chain;
        },
        where(expr: unknown) {
          whereExpr = expr;
          return chain;
        },
        orderBy() {
          return chain;
        },
        limit(count: number) {
          maxRows = count;
          return execute();
        },
        then<TResult1 = Array<Record<string, unknown>>>(
          onfulfilled?: ((value: Array<Record<string, unknown>>) => TResult1 | PromiseLike<TResult1>) | null,
        ) {
          return execute().then(onfulfilled ?? undefined);
        },
      };
      return chain;
    },
    insert(table: Table) {
      return {
        values(value: Record<string, unknown>) {
          const record: Record<string, unknown> = {
            id: crypto.randomUUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            revokedAt: null,
            isUploaded: false,
            verified: false,
            isPublished: false,
            applicationStatus: "PENDING",
            reviewNotes: "",
            ...value,
          };
          getRows(table).push(record);
          return {
            async returning() {
              return [{ ...record }];
            },
          };
        },
      };
    },
    update(table: Table) {
      let patch: Record<string, unknown> = {};
      let whereExpr: unknown = null;
      const runUpdate = async () => {
        const name = getTableName(table);
        const predicates = extractPredicates(whereExpr);
        const updated: Array<Record<string, unknown>> = [];
        for (const row of getRows(table)) {
          if (rowMatchesPredicates(row, name, predicates)) {
            Object.assign(row, patch);
            updated.push({ ...row });
          }
        }
        return updated;
      };
      return {
        set(values: Record<string, unknown>) {
          patch = values;
          return {
            where(expr: unknown) {
              whereExpr = expr;
              return {
                returning() {
                  return runUpdate();
                },
                then<TResult1 = Array<Record<string, unknown>>>(
                  onfulfilled?: ((value: Array<Record<string, unknown>>) => TResult1 | PromiseLike<TResult1>) | null,
                ) {
                  return runUpdate().then(onfulfilled ?? undefined);
                },
              };
            },
          };
        },
      };
    },
    async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      return fn(db as unknown);
    },
  };

  return db;
}

class MemoryRateLimitStore implements RateLimitStore {
  private readonly counts = new Map<string, { count: number; expiresAt: number }>();

  async check(key: string, limit: number, windowSeconds: number) {
    const now = Date.now();
    const existing = this.counts.get(key);
    const active = existing && existing.expiresAt > now
      ? existing
      : { count: 0, expiresAt: now + windowSeconds * 1000 };
    if (active.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((active.expiresAt - now) / 1000)),
      };
    }
    const nextCount = active.count + 1;
    this.counts.set(key, { count: nextCount, expiresAt: active.expiresAt });
    return {
      allowed: true,
      remaining: Math.max(0, limit - nextCount),
      retryAfterSeconds: Math.max(1, Math.ceil((active.expiresAt - now) / 1000)),
    };
  }
}

function buildTestEnv(extra: Partial<Bindings> = {}): Bindings {
  return {
    DATABASE_URL: "postgres://offline-test:5432/imperiial",
    FIREBASE_PROJECT_ID: "demo-project",
    ADMIN_WEB_ORIGIN: "https://imperiial.tech",
    PUBLIC_WEB_ORIGIN: "https://imperiial.tech",
    R2_ACCOUNT_ID: "test-account",
    R2_ACCESS_KEY_ID: "test-key",
    R2_SECRET_ACCESS_KEY: "test-secret",
    R2_BUCKET_NAME: "imperiial-media",
    R2_PUBLIC_BASE_URL: "https://media.imperiial.tech",
    ...extra,
  };
}

function mountOwnerTestApp(options: {
  db: ReturnType<typeof createInMemoryOwnerDb>;
  emailVerified?: boolean;
  uid?: string;
  email?: string;
  rateLimitStore?: RateLimitStore;
  fetchFn?: typeof fetch;
}) {
  const api = new Hono<ApiEnv>();
  let currentUid = options.uid ?? "firebase-owner-1";
  let currentEmail = options.email ?? "founder@orbit.example";
  let currentVerified = options.emailVerified ?? true;

  const ownerRoutes = createOwnerPortalRoutes({
    getDb: () => options.db as unknown as Database,
    verifyToken: async () => ({
      uid: currentUid,
      email: currentEmail,
      emailVerified: currentVerified,
      displayName: "Founder User",
    }),
    rateLimitStore: options.rateLimitStore,
    fetchFn: options.fetchFn,
  });

  api.route("/api/v1/owner", ownerRoutes);
  return {
    api,
    setIdentity(next: { uid?: string; email?: string; emailVerified?: boolean }) {
      if (next.uid !== undefined) currentUid = next.uid;
      if (next.email !== undefined) currentEmail = next.email;
      if (next.emailVerified !== undefined) currentVerified = next.emailVerified;
    },
  };
}

function extractSessionCookie(response: Response): string {
  const raw = response.headers.get("set-cookie") ?? "";
  const tokenPart = raw.split(";")[0];
  assert.ok(tokenPart && tokenPart.includes("="), "Expected session cookie in response");
  assert.ok(raw.includes("HttpOnly"), "Session cookie must be HttpOnly");
  assert.ok(raw.includes("SameSite=Lax"), "Session cookie must enforce SameSite=Lax");
  return tokenPart;
}

test("Owner auth enforces verified email, allowOwnerRegistrations, valid session, expiry, and rolling rate limit", async () => {
  const db = createInMemoryOwnerDb({ allowRegistrations: true });
  const rateStore = new MemoryRateLimitStore();
  const { api, setIdentity } = mountOwnerTestApp({ db, emailVerified: false, rateLimitStore: rateStore });
  const env = buildTestEnv();

  // Unverified Firebase email cannot create a session
  const unverifiedRes = await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", "cf-connecting-ip": "203.0.113.10" },
    body: JSON.stringify({ idToken: "token-unverified", createIfMissing: true }),
  }, env);
  assert.equal(unverifiedRes.status, 403);
  const unverifiedJson = await unverifiedRes.json() as { error: { code: string } };
  assert.equal(unverifiedJson.error.code, "EMAIL_NOT_VERIFIED");
  assert.equal(db.tables.startup_owner_sessions.length, 0);

  // Disabled registration blocks new owner creation
  db.tables.website_settings[0] = { id: "sys-1", key: "system", publishedValue: { allowOwnerRegistrations: false } };
  setIdentity({ emailVerified: true });
  const regDisabledRes = await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", "cf-connecting-ip": "203.0.113.11" },
    body: JSON.stringify({ idToken: "token-verified", createIfMissing: true }),
  }, env);
  assert.equal(regDisabledRes.status, 403);
  assert.equal((await regDisabledRes.json() as { error: { code: string } }).error.code, "REGISTRATION_DISABLED");

  // Re-enable registration -> verified owner gets session cookie
  db.tables.website_settings[0] = { id: "sys-1", key: "system", publishedValue: { allowOwnerRegistrations: true } };
  const okRes = await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", "cf-connecting-ip": "203.0.113.12" },
    body: JSON.stringify({ idToken: "token-verified", createIfMissing: true }),
  }, env);
  assert.equal(okRes.status, 200);
  const cookie = extractSessionCookie(okRes);
  assert.ok(cookie.startsWith("__Host-imperiial_owner_session="));

  const meRes = await api.request("https://imperiial.tech/api/v1/owner/auth/me", {
    headers: { Cookie: cookie },
  }, env);
  assert.equal(meRes.status, 200);

  // Invalid cookie rejected
  const invalidCookieRes = await api.request("https://imperiial.tech/api/v1/owner/auth/me", {
    headers: { Cookie: "__Host-imperiial_owner_session=tampered-invalid-token" },
  }, env);
  assert.equal(invalidCookieRes.status, 401);

  // Expired session rejected
  const sessionRow = db.tables.startup_owner_sessions[0];
  assert.ok(sessionRow);
  sessionRow.expiresAt = new Date(Date.now() - 60_000);
  const expiredRes = await api.request("https://imperiial.tech/api/v1/owner/auth/me", {
    headers: { Cookie: cookie },
  }, env);
  assert.equal(expiredRes.status, 401);

  // Registration rate limit blocks 6th registration attempt from same IP
  setIdentity({ uid: "other-uid", email: "second@orbit.example", emailVerified: true });
  for (let i = 0; i < 5; i += 1) {
    await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Owner-Request": "1", "cf-connecting-ip": "198.51.100.7" },
      body: JSON.stringify({ idToken: `firebase-token-${i}`, createIfMissing: true }),
    }, env);
  }
  const rateBlocked = await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", "cf-connecting-ip": "198.51.100.7" },
    body: JSON.stringify({ idToken: "firebase-token-6", createIfMissing: true }),
  }, env);
  assert.equal(rateBlocked.status, 429);
  assert.ok(rateBlocked.headers.get("Retry-After"));
});

test("Owner media upload enforces raster MIME, 5MB limit, binary signature, and cross-owner isolation", async () => {
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const db = createInMemoryOwnerDb({ allowRegistrations: true });
  const env = buildTestEnv();

  const mockFetchStatus = 206;
  const mockFetchContentType = "image/png";
  let mockFetchBytes = pngHeader;
  const mockFetchSize = 1024;

  const { api, setIdentity } = mountOwnerTestApp({
    db,
    fetchFn: (async () => new Response(mockFetchBytes, {
      status: mockFetchStatus,
      headers: {
        "content-type": mockFetchContentType,
        "content-range": `bytes 0-${mockFetchBytes.byteLength - 1}/${mockFetchSize}`,
      },
    })) as typeof fetch,
  });

  // Sign in Owner A
  const sessionA = extractSessionCookie(await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1" },
    body: JSON.stringify({ idToken: "firebase-token-owner-a", createIfMissing: true }),
  }, env));

  // Reject SVG & >5MB uploads
  const svgRes = await api.request("https://imperiial.tech/api/v1/owner/media/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({ filename: "xss.svg", mimeType: "image/svg+xml", sizeBytes: 512, purpose: "logo" }),
  }, env);
  assert.equal(svgRes.status, 400);

  const hugeRes = await api.request("https://imperiial.tech/api/v1/owner/media/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({ filename: "huge.png", mimeType: "image/png", sizeBytes: 6 * 1024 * 1024, purpose: "logo" }),
  }, env);
  assert.equal(hugeRes.status, 400);

  // Valid upload request -> presigned URL + complete verification
  const validReq = await api.request("https://imperiial.tech/api/v1/owner/media/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({ filename: "logo.png", mimeType: "image/png", sizeBytes: 1024, purpose: "logo" }),
  }, env);
  assert.equal(validReq.status, 201);
  const validJson = await validReq.json() as { data: { asset: { id: string; objectKey: string }; uploadUrl: string } };
  assert.ok(validJson.data.asset.objectKey.startsWith("owners/"));
  assert.ok(validJson.data.uploadUrl.includes("X-Amz-Signature="));

  // Fake binary bytes fail signature check
  mockFetchBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]); // MZ executable bytes
  const badSig = await api.request(`https://imperiial.tech/api/v1/owner/media/${validJson.data.asset.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: "{}",
  }, env);
  assert.equal(badSig.status, 415);

  // Valid PNG signature passes completion
  mockFetchBytes = pngHeader;
  const completeOk = await api.request(`https://imperiial.tech/api/v1/owner/media/${validJson.data.asset.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: "{}",
  }, env);
  assert.equal(completeOk.status, 200);

  // Sign in Owner B -> cannot verify or use Owner A's media asset
  setIdentity({ uid: "firebase-owner-b", email: "ownerb@other.example", emailVerified: true });
  const sessionB = extractSessionCookie(await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1" },
    body: JSON.stringify({ idToken: "firebase-token-owner-b", createIfMissing: true }),
  }, env));

  const crossComplete = await api.request(`https://imperiial.tech/api/v1/owner/media/${validJson.data.asset.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionB },
    body: "{}",
  }, env);
  assert.equal(crossComplete.status, 403);

  const crossStartupAttach = await api.request("https://imperiial.tech/api/v1/owner/startup", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionB },
    body: JSON.stringify({
      name: "Other Co",
      slug: "other-co",
      tagline: "Trying to attach someone else's asset",
      industry: "Technology",
      logoMediaId: validJson.data.asset.id,
    }),
  }, env);
  assert.equal(crossStartupAttach.status, 403);
});

test("Owner onboarding enforces plot claim uniqueness, profile re-review, and staged building customization", async () => {
  const districtId = crypto.randomUUID();
  const plotId = crypto.randomUUID();
  const templateId = crypto.randomUUID();
  const db = createInMemoryOwnerDb({
    allowRegistrations: true,
    districts: [{ id: districtId, slug: "technology", name: "Technology District" }],
    plots: [{ id: plotId, plotNumber: "TECH-01", districtId, status: "AVAILABLE", assignedStartupId: null, deletedAt: null }],
    templates: [{ id: templateId, name: "Startup Office", key: "startup-office", width: 7, depth: 7, height: 7, floors: 3, defaultColor: "#397BFF" }],
  });
  const env = buildTestEnv();
  const { api, setIdentity } = mountOwnerTestApp({ db });

  const sessionA = extractSessionCookie(await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1" },
    body: JSON.stringify({ idToken: "firebase-token-owner-a", createIfMissing: true }),
  }, env));

  // Create startup profile A
  const createRes = await api.request("https://imperiial.tech/api/v1/owner/startup", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({
      name: "Orbit Cloud",
      slug: "orbit-cloud",
      tagline: "Serverless telemetry for edge teams",
      industry: "Technology",
      requestedDistrictSlug: "technology",
    }),
  }, env);
  assert.equal(createRes.status, 201);

  // Owner A requests AVAILABLE plot -> plot enters PENDING_APPROVAL and plot history logs PLOT_REQUESTED
  const reqPlotRes = await api.request("https://imperiial.tech/api/v1/owner/startup/plot-request", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({ plotId, notes: "Near core intersection" }),
  }, env);
  assert.equal(reqPlotRes.status, 200);
  assert.equal(db.tables.city_plots[0]?.status, "PENDING_APPROVAL");
  assert.equal(db.tables.city_plot_history[0]?.action, "PLOT_REQUESTED");

  // Duplicate plot claim by Owner B fails with 409
  setIdentity({ uid: "owner-b-uid", email: "b@orbit.example", emailVerified: true });
  const sessionB = extractSessionCookie(await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1" },
    body: JSON.stringify({ idToken: "firebase-token-owner-b", createIfMissing: true }),
  }, env));
  await api.request("https://imperiial.tech/api/v1/owner/startup", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionB },
    body: JSON.stringify({
      name: "Second Co",
      slug: "second-co",
      tagline: "Trying to claim the same plot",
      industry: "Technology",
    }),
  }, env);
  const dupPlotRes = await api.request("https://imperiial.tech/api/v1/owner/startup/plot-request", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionB },
    body: JSON.stringify({ plotId, notes: "Conflict test" }),
  }, env);
  assert.equal(dupPlotRes.status, 409);

  // Building customization blocked before approval
  const blockedBuild = await api.request("https://imperiial.tech/api/v1/owner/startup/building", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({ nameboardText: "ORBIT", customColor: "#00D4FF" }),
  }, env);
  assert.equal(blockedBuild.status, 403);

  // Simulate admin approval & building allocation -> owner stages pendingReview without changing live nameboard
  const startupA = db.tables.startups[0];
  assert.ok(startupA);
  startupA.applicationStatus = "APPROVED";
  startupA.isPublished = true;
  db.tables.city_buildings.push({
    id: crypto.randomUUID(),
    plotId,
    startupId: startupA.id,
    templateId,
    nameboardText: "ORBIT CLOUD",
    customColor: "#397BFF",
    logoMediaId: null,
    customConfig: {},
    isPublished: true,
    deletedAt: null,
  });

  const stageRes = await api.request("https://imperiial.tech/api/v1/owner/startup/building", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({ nameboardText: "ORBIT HQ", customColor: "#00D4FF", customConfig: { subtitle: "Edge Lab" } }),
  }, env);
  assert.equal(stageRes.status, 200);
  const bldg = db.tables.city_buildings[0];
  assert.ok(bldg);
  assert.equal(bldg.nameboardText, "ORBIT CLOUD"); // Live nameboard preserved until admin reviews!
  const cfg = bldg.customConfig as { reviewStatus?: string; pendingReview?: { nameboardText?: string } };
  assert.equal(cfg.reviewStatus, "PENDING_REVIEW");
  assert.equal(cfg.pendingReview?.nameboardText, "ORBIT HQ");

  // Editing an approved startup profile moves status back to PENDING and unpublishes until re-reviewed
  const editRes = await api.request("https://imperiial.tech/api/v1/owner/startup", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1", Cookie: sessionA },
    body: JSON.stringify({
      name: "Orbit Cloud",
      slug: "orbit-cloud",
      tagline: "Updated tagline requiring admin re-review",
      industry: "Technology",
    }),
  }, env);
  assert.equal(editRes.status, 200);
  assert.equal(startupA.applicationStatus, "PENDING");
  assert.equal(startupA.isPublished, false);
});

test("Admin login rate limiting enforces limits and fails open when store errors or is unconfigured", async () => {
  const rateStore = new MemoryRateLimitStore();
  const adminAuth = createAdminAuthRoutes({ rateLimitStore: rateStore });
  const env = buildTestEnv();

  for (let i = 0; i < 10; i += 1) {
    const res = await adminAuth.request("https://imperiial.tech/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "192.0.2.50" },
      body: JSON.stringify({}),
    }, env);
    assert.equal(res.status, 401);
  }
  const blocked = await adminAuth.request("https://imperiial.tech/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "cf-connecting-ip": "192.0.2.50" },
    body: JSON.stringify({}),
  }, env);
  assert.equal(blocked.status, 429);

  // Degraded store fails open without locking out admins
  const brokenStore: RateLimitStore = {
    async check() {
      throw new Error("KV timeout");
    },
  };
  const degradedRes = await checkAuthRateLimit(undefined, {
    scope: "admin-login",
    ip: "192.0.2.51",
    limit: 5,
    windowSeconds: 60,
    storeOverride: brokenStore,
  });
  assert.equal(degradedRes.allowed, true);
  assert.equal(degradedRes.remaining, 5);

  // KvRateLimitStore increments and enforces limits cleanly
  const kvMemory = new Map<string, string>();
  const kvStore = new KvRateLimitStore({
    async get(key: string) { return kvMemory.get(key) ?? null; },
    async put(key: string, value: string) { kvMemory.set(key, value); },
  });
  assert.equal((await kvStore.check("k1", 2, 60)).allowed, true);
  assert.equal((await kvStore.check("k1", 2, 60)).allowed, true);
  assert.equal((await kvStore.check("k1", 2, 60)).allowed, false);
});

test("Dynamic district routing resolves database-created districts and returns 404 for unknown/inactive districts", async () => {
  const customCity: PublicCitySnapshot = {
    source: "database",
    districts: [
      {
        id: "dist-robotics",
        slug: "robotics",
        name: "Robotics District",
        industry: "Automation",
        description: "Autonomous hardware labs.",
        symbol: "RB",
        accent: "blue",
        color: "#397BFF",
        imageUrl: null,
        centerX: 60,
        centerZ: 20,
        width: 36,
        depth: 32,
        position: 6,
        startupCount: 1,
      },
    ],
    roads: [],
    plots: [],
    templates: [],
    buildings: [],
    appearance: {
      skyColor: "#08131f",
      fogColor: "#08131f",
      accentColor: "#397BFF",
      ambientIntensity: 0.72,
      landmarkTitle: "IMPERIIAL",
      welcomeBanner: "Live city",
    },
  };

  const customStartups: PublicStartupProfile[] = [
    {
      id: "st-1",
      slug: "kinetix-robotics",
      name: "Kinetix Robotics",
      tagline: "Warehouse mobile actuators",
      description: "",
      industry: "Automation",
      districtSlug: "robotics",
      roadName: "Automation Way",
      plotNumber: "RB-01",
      verified: true,
      logoUrl: null,
      coverUrl: null,
      websiteUrl: "https://kinetix.example",
      publishedAt: new Date().toISOString(),
      foundedYear: 2025,
      founderInfo: "Team",
      teamInfo: "12 engineers",
      productsServices: ["Autonomous Arms"],
      socialLinks: [],
    },
  ];

  const discovery = createStartupDiscoveryRoutes({
    loadDbData: async () => ({ startups: customStartups, city: customCity }),
  });

  const env = buildTestEnv();
  const customDistrictRes = await discovery.request("https://imperiial.tech/districts/robotics", {}, env);
  assert.equal(customDistrictRes.status, 200);
  const distJson = await customDistrictRes.json() as { data: { name: string } };
  assert.equal(distJson.data.name, "Robotics District");

  const filteredListRes = await discovery.request("https://imperiial.tech/?district=robotics", {}, env);
  assert.equal(filteredListRes.status, 200);
  const listJson = await filteredListRes.json() as { data: { items: Array<{ slug: string }> } };
  assert.equal(listJson.data.items.length, 1);
  assert.equal(listJson.data.items[0]?.slug, "kinetix-robotics");

  const missingDistrictRes = await discovery.request("https://imperiial.tech/districts/ghost-district", {}, env);
  assert.equal(missingDistrictRes.status, 404);
});

test("Render TLS proxy sets SameSite=None; Secure; __Host- cookies for cross-origin frontends", async () => {
  const db = createInMemoryOwnerDb({ allowRegistrations: true });
  const { api } = mountOwnerTestApp({ db });
  const env = buildTestEnv({
    PUBLIC_WEB_ORIGIN: "https://imperiial.tech,https://preview.imperiial-web.workers.dev",
  });

  // Simulate Render TLS proxy forwarding internal HTTP URL with x-forwarded-proto: https + cross-origin host
  const crossRes = await api.request("http://imperiial-api.onrender.com/api/v1/owner/auth/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Owner-Request": "1",
      "Origin": "https://imperiial.tech",
      "Host": "imperiial-api.onrender.com",
      "x-forwarded-proto": "https",
    },
    body: JSON.stringify({ idToken: "firebase-token-render-1", createIfMissing: true }),
  }, env);

  assert.equal(crossRes.status, 200);
  const setCookie = crossRes.headers.get("set-cookie") ?? "";
  assert.ok(setCookie.startsWith("__Host-imperiial_owner_session="), "Expected __Host- prefix behind HTTPS proxy");
  assert.ok(setCookie.includes("Secure"), "Expected Secure flag behind x-forwarded-proto: https");
  assert.ok(setCookie.includes("SameSite=None"), "Expected SameSite=None for cross-origin Render + Cloudflare setup");
});
