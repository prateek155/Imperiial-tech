import assert from "node:assert/strict";
import test from "node:test";
import { getTableName, type Table } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import type { Database } from "@imperiial/database";
import type { ApiEnv } from "../src/env";
import { createProgramsRoutes, programsAdminRoutes } from "../src/routes/programs";

function snakeToCamel(value: string): string {
  return value.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

type Predicate =
  | { kind: "eq"; table: string; field: string; value: unknown }
  | { kind: "gt"; table: string; field: string; value: unknown }
  | { kind: "ilike"; table: string; field: string; value: string };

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
      const opText = Array.isArray(opChunk?.value) ? opChunk.value.join("").trim().toLowerCase() : "";
      const valChunk = chunks[i + 2] as unknown;
      const hasVal = valChunk !== undefined && valChunk !== null;
      const extractedVal =
        typeof valChunk === "object" && valChunk !== null && "value" in valChunk
          ? (valChunk as { value: unknown }).value
          : valChunk;
      if (opText === "=" && hasVal) {
        predicates.push({ kind: "eq", table, field, value: extractedVal });
      } else if (opText === ">" && hasVal) {
        predicates.push({ kind: "gt", table, field, value: extractedVal });
      } else if (opText.includes("like") && hasVal) {
        predicates.push({ kind: "ilike", table, field, value: String(extractedVal) });
      }
    }
  }
  return predicates;
}

function rowMatches(row: Record<string, unknown>, tableName: string, predicates: Predicate[]): boolean {
  for (const pred of predicates) {
    if (pred.table !== tableName) continue;
    const actual = row[pred.field];
    if (pred.kind === "eq" && actual !== pred.value) return false;
    if (pred.kind === "gt") {
      const a = actual instanceof Date ? actual.getTime() : Number(actual);
      const b = pred.value instanceof Date ? pred.value.getTime() : Number(pred.value);
      if (!(a > b)) return false;
    }
    if (pred.kind === "ilike") {
      const prefix = pred.value.replace(/%$/, "").toLowerCase();
      if (typeof actual !== "string" || !actual.toLowerCase().startsWith(prefix)) return false;
    }
  }
  return true;
}

function createProgramsMockDb() {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    website_settings: [],
    contact_submissions: [],
  };
  const getRows = (table: Table) => {
    const name = getTableName(table);
    if (!tables[name]) tables[name] = [];
    return tables[name];
  };

  return {
    tables,
    select(selection?: Record<string, unknown>) {
      let fromTable: Table | null = null;
      let whereExpr: unknown = null;
      const run = async () => {
        if (!fromTable) return [];
        const name = getTableName(fromTable);
        const preds = extractPredicates(whereExpr);
        const rows = getRows(fromTable).filter((r) => rowMatches(r, name, preds));
        if (selection && "value" in selection) {
          return [{ value: rows.length }];
        }
        return rows.map((row) => ({ ...row }));
      };
      const chain = {
        from(t: Table) { fromTable = t; return chain; },
        where(expr: unknown) { whereExpr = expr; return chain; },
        orderBy() { return chain; },
        limit() { return run(); },
        then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => run().then(resolve, reject),
      };
      return chain;
    },
    insert(table: Table) {
      return {
        values(vals: Record<string, unknown>) {
          const now = new Date();
          const row = {
            id: crypto.randomUUID(),
            createdAt: now,
            updatedAt: now,
            isRead: false,
            status: "NEW",
            ...vals,
          };
          getRows(table).push(row);
          return {
            returning: async () => [{ ...row }],
            then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => Promise.resolve(undefined).then(resolve, reject),
          };
        },
      };
    },
    update(table: Table) {
      let patch: Record<string, unknown> = {};
      let whereExpr: unknown = null;
      const run = async () => {
        const name = getTableName(table);
        const preds = extractPredicates(whereExpr);
        const updated: Array<Record<string, unknown>> = [];
        for (const row of getRows(table)) {
          if (rowMatches(row, name, preds)) {
            Object.assign(row, patch);
            updated.push({ ...row });
          }
        }
        return updated;
      };
      return {
        set(next: Record<string, unknown>) { patch = next; return this; },
        where(expr: unknown) { whereExpr = expr; return this; },
        returning: () => run(),
        then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => run().then(resolve, reject),
      };
    },
    delete(table: Table) {
      let whereExpr: unknown = null;
      return {
        where(expr: unknown) { whereExpr = expr; return this; },
        returning: async () => {
          const name = getTableName(table);
          const preds = extractPredicates(whereExpr);
          const list = getRows(table);
          const kept: Array<Record<string, unknown>> = [];
          const removed: Array<Record<string, unknown>> = [];
          for (const row of list) {
            if (rowMatches(row, name, preds)) removed.push(row);
            else kept.push(row);
          }
          tables[name] = kept;
          return removed;
        },
      };
    },
  };
}

function createTestHarness() {
  const db = createProgramsMockDb();
  const fakeAdmin: MiddlewareHandler<ApiEnv> = async (context, next) => {
    context.set("admin", {
      id: "admin-1",
      email: "admin@imperiial.tech",
      displayName: "Admin",
      roles: ["SUPER_ADMIN"],
      permissions: ["website.read", "website.manage", "inquiries.read", "inquiries.manage"],
    });
    await next();
  };
  const passThrough: MiddlewareHandler<ApiEnv> = async (_c, next) => next();

  const { publicRoutes, applyRoutes, adminRoutes } = createProgramsRoutes({
    getDb: () => db as unknown as Database,
    requireAdminMiddleware: fakeAdmin,
    auditMiddleware: passThrough,
    requirePermissionMiddleware: () => passThrough,
  });

  const app = new Hono<ApiEnv>();
  app.route("/api/v1/public/programs", publicRoutes);
  app.route("/api/v1/programs", applyRoutes);
  app.route("/api/v1/admin/programs", adminRoutes);
  return { app, db };
}

test("unauthenticated admin program routes reject access", async () => {
  const res = await programsAdminRoutes.request("/config");
  assert.equal(res.status, 401);
});

test("programs lifecycle: public visibility, admin toggle, application submission & status review", async () => {
  const { app } = createTestHarness();

  // 1. Both programs start enabled on public endpoint
  const listRes = await app.request("/api/v1/public/programs");
  assert.equal(listRes.status, 200);
  const listJson = (await listRes.json()) as { success: boolean; data: Array<{ slug: string; enabled: boolean }> };
  assert.equal(listJson.data.length, 2);
  assert.deepEqual(listJson.data.map((p) => p.slug), ["campus-ambassador", "internship"]);

  // 2. Submit an Internship application with optional links & work experience
  const applyRes = await app.request("/api/v1/programs/internship/apply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      "X-Program-Form": "1",
    },
    body: JSON.stringify({
      name: "Aarav Sharma",
      email: "aarav@university.edu",
      phone: "+91 98765 43210",
      universityName: "Delhi Technological University",
      course: "B.Tech Computer Science",
      linkedinUrl: "https://linkedin.com/in/aarav-sharma",
      githubUrl: "https://github.com/aaravsharma",
      workExperience: "Built React & Node microservices during summer project.",
      trackOrYear: "Full-Stack Web Engineering",
      durationOrClubs: "12 Weeks (Immediate)",
      motivation: "I love shipping end-to-end TypeScript applications and want to work on real products.",
    }),
  });
  assert.equal(applyRes.status, 201);
  const applyJson = (await applyRes.json()) as { data: { id: string; referenceId: string } };
  assert.ok(applyJson.data.id);
  assert.ok(applyJson.data.referenceId.startsWith("PRG-"));

  // 3. Reject invalid javascript: URL in LinkedIn field
  const badUrlRes = await app.request("/api/v1/programs/campus-ambassador/apply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      "X-Program-Form": "1",
    },
    body: JSON.stringify({
      name: "Riya Verma",
      email: "riya@college.edu",
      phone: "+91 98111 22334",
      universityName: "NIT Kurukshetra",
      course: "B.Tech IT",
      linkedinUrl: "javascript:alert(1)",
      trackOrYear: "3rd Year",
      motivation: "Want to lead tech workshops on my campus.",
    }),
  });
  assert.equal(badUrlRes.status, 400);

  // 4. Admin fetches applications and updates status to DISCUSSION then ACCEPTED
  const appsRes = await app.request("/api/v1/admin/programs/applications");
  assert.equal(appsRes.status, 200);
  const appsJson = (await appsRes.json()) as { data: Array<{ id: string; reviewStatus: string; universityName: string }> };
  assert.equal(appsJson.data.length, 1);
  assert.equal(appsJson.data[0]?.universityName, "Delhi Technological University");
  assert.equal(appsJson.data[0]?.reviewStatus, "PENDING");

  const patchRes = await app.request(`/api/v1/admin/programs/applications/${appsJson.data[0]?.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewStatus: "ACCEPTED", adminReplyNote: "Scheduled onboarding call." }),
  });
  assert.equal(patchRes.status, 200);
  const patchJson = (await patchRes.json()) as { data: { reviewStatus: string; adminReplyNote: string } };
  assert.equal(patchJson.data.reviewStatus, "ACCEPTED");
  assert.equal(patchJson.data.adminReplyNote, "Scheduled onboarding call.");

  // 5. Admin toggles Internship OFF -> public listing hides it & apply rejects with 403
  const toggleOffRes = await app.request("/api/v1/admin/programs/internship/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      enabled: false,
      title: "Engineering & Product Internship",
      badge: "INTERNSHIP",
      ctaLabel: "Internship Program",
      summary: "Paused cohort summary text for testing.",
      description: "Full description for internship program testing and configuration.",
      eligibility: ["B.Tech / BCA students"],
      requirements: ["GitHub portfolio required"],
      highlights: ["Mentorship"],
    }),
  });
  assert.equal(toggleOffRes.status, 200);

  const afterToggleList = await app.request("/api/v1/public/programs");
  const afterToggleJson = (await afterToggleList.json()) as { data: Array<{ slug: string }> };
  assert.deepEqual(afterToggleJson.data.map((p) => p.slug), ["campus-ambassador"]);

  const closedApplyRes = await app.request("/api/v1/programs/internship/apply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      "X-Program-Form": "1",
    },
    body: JSON.stringify({
      name: "Late Applicant",
      email: "late@college.edu",
      phone: "+91 98111 00000",
      universityName: "IIT Delhi",
      course: "B.Tech CSE",
      trackOrYear: "Backend Engineering",
      motivation: "Submitting after program was toggled off by admin.",
    }),
  });
  assert.equal(closedApplyRes.status, 403);
});
