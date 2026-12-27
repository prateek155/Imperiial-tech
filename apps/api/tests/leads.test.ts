import assert from "node:assert/strict";
import test from "node:test";
import { getTableName, type Table } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import type { Database } from "@imperiial/database";
import type { ApiEnv } from "../src/env";
import { createLeadsRoutes, leadsAdminRoutes, MAX_LEADS_PER_PAGE } from "../src/routes/leads";

function snakeToCamel(value: string): string {
  return value.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

type Predicate =
  | { kind: "eq"; table: string; field: string; value: unknown }
  | { kind: "inArray"; table: string; field: string; values: unknown[] }
  | { kind: "ilikeAny"; pattern: string };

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
      const extractedVal =
        typeof valChunk === "object" && valChunk !== null && "value" in valChunk
          ? (valChunk as { value: unknown }).value
          : valChunk;

      if (opText === "=" && extractedVal !== undefined) {
        predicates.push({ kind: "eq", table, field, value: extractedVal });
      } else if (opText.includes("in (")) {
        const listVals: unknown[] = [];
        for (let j = i + 2; j < chunks.length; j += 1) {
          const item = chunks[j] as unknown;
          if (typeof item === "object" && item !== null && "value" in item) {
            const v = (item as { value: unknown }).value;
            if (Array.isArray(v) && v.every((s) => typeof s === "string")) {
              if (v.join("").includes(")")) break;
              continue;
            }
            listVals.push(v);
          } else if (typeof item === "string" || typeof item === "number") {
            listVals.push(item);
          }
        }
        predicates.push({ kind: "inArray", table, field, values: listVals });
      } else if (opText.includes("like") && typeof extractedVal === "string") {
        predicates.push({ kind: "ilikeAny", pattern: extractedVal });
      }
    }
  }
  return predicates;
}

function createLeadsMockDb() {
  const rows: Array<Record<string, unknown>> = [];

  function matchRows(whereExpr: unknown) {
    const preds = extractPredicates(whereExpr);
    if (!preds.length) return [...rows];
    const eqPreds = preds.filter((p): p is Extract<Predicate, { kind: "eq" }> => p.kind === "eq");
    const inPreds = preds.filter((p): p is Extract<Predicate, { kind: "inArray" }> => p.kind === "inArray");
    const searchPred = preds.find((p): p is Extract<Predicate, { kind: "ilikeAny" }> => p.kind === "ilikeAny");

    return rows.filter((row) => {
      for (const eqp of eqPreds) {
        if (row[eqp.field] !== eqp.value) return false;
      }
      for (const inp of inPreds) {
        if (!inp.values.includes(row[inp.field])) return false;
      }
      if (searchPred) {
        const needle = searchPred.pattern.replace(/^%|%$/g, "").toLowerCase();
        const hay = `${row.name ?? ""} ${row.phone ?? ""} ${row.email ?? ""} ${row.category ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }

  return {
    rows,
    select(selection?: Record<string, unknown>) {
      let whereExpr: unknown = null;
      let grouped = false;
      let maxRows: number | null = null;
      let skipRows = 0;

      const execute = async () => {
        const matched = matchRows(whereExpr);
        if (grouped) {
          const map = new Map<string, number>();
          for (const r of matched) {
            const cat = String(r.category ?? "");
            map.set(cat, (map.get(cat) ?? 0) + 1);
          }
          return Array.from(map.entries()).map(([category, cnt]) => ({ category, count: cnt }));
        }
        if (selection && "value" in selection) {
          return [{ value: matched.length }];
        }
        const sorted = [...matched].reverse();
        const sliced = maxRows !== null ? sorted.slice(skipRows, skipRows + maxRows) : sorted.slice(skipRows);
        return sliced.map((r) => ({ ...r }));
      };

      const chain = {
        from() { return chain; },
        where(expr: unknown) { whereExpr = expr; return chain; },
        groupBy() { grouped = true; return chain; },
        orderBy() { return chain; },
        limit(n: number) { maxRows = n; return chain; },
        offset(n: number) { skipRows = n; return execute(); },
        then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => execute().then(resolve, reject),
      };
      return chain;
    },
    insert() {
      return {
        values(input: Record<string, unknown> | Array<Record<string, unknown>>) {
          const list = Array.isArray(input) ? input : [input];
          const inserted = list.map((item) => {
            const now = new Date();
            const record = {
              id: crypto.randomUUID(),
              createdAt: now,
              updatedAt: now,
              ...item,
            };
            rows.push(record);
            return { ...record };
          });
          return {
            returning: async () => inserted,
            then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => Promise.resolve(undefined).then(resolve, reject),
          };
        },
      };
    },
    update() {
      let patch: Record<string, unknown> = {};
      let whereExpr: unknown = null;
      return {
        set(next: Record<string, unknown>) { patch = next; return this; },
        where(expr: unknown) { whereExpr = expr; return this; },
        returning: async () => {
          const matched = matchRows(whereExpr);
          for (const target of matched) {
            const found = rows.find((r) => r.id === target.id);
            if (found) Object.assign(found, patch);
          }
          return matched.map((m) => ({ ...rows.find((r) => r.id === m.id) }));
        },
      };
    },
    delete() {
      let whereExpr: unknown = null;
      return {
        where(expr: unknown) { whereExpr = expr; return this; },
        returning: async () => {
          const preds = extractPredicates(whereExpr);
          const idPred = preds.find((p): p is Extract<Predicate, { kind: "eq" }> => p.kind === "eq" && p.field === "id");
          const idx = rows.findIndex((r) => r.id === idPred?.value);
          if (idx === -1) return [];
          const [removed] = rows.splice(idx, 1);
          return [{ id: removed?.id }];
        },
      };
    },
  };
}

function createHarness() {
  const db = createLeadsMockDb();
  const fakeAdmin: MiddlewareHandler<ApiEnv> = async (context, next) => {
    context.set("admin", {
      id: "admin-1",
      email: "admin@imperiialco.tech",
      displayName: "Admin",
      roles: ["SUPER_ADMIN"],
      permissions: ["inquiries.read", "inquiries.manage"],
    });
    await next();
  };
  const passThrough: MiddlewareHandler<ApiEnv> = async (_c, next) => next();

  const routes = createLeadsRoutes({
    getDb: () => db as unknown as Database,
    requireAdminMiddleware: fakeAdmin,
    auditMiddleware: passThrough,
    requirePermissionMiddleware: () => passThrough,
  });

  const app = new Hono<ApiEnv>();
  app.route("/api/v1/admin/leads", routes);
  return { app, db };
}

test("unauthenticated leads route returns 401", async () => {
  const res = await leadsAdminRoutes.request("/");
  assert.equal(res.status, 401);
});

test("leads CRUD, bulk CSV import with dedup, max-50 server pagination, and safe CSV export", async () => {
  const { app } = createHarness();

  // 1. Create a single lead
  const createRes = await app.request("/api/v1/admin/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Apex Care Pharmacy",
      phone: "+91 98765 11223",
      email: "contact@apexpharmacy.in",
      category: "Pharmacy",
    }),
  });
  assert.equal(createRes.status, 201);

  // 2. Bulk import 75 rows (plus 1 duplicate + 1 formula injection test row)
  const bulkRows: Array<{ name: string; phone: string; email: string; category: string }> = [
    { name: "Duplicate Pharmacy", phone: "+91 98765 11223", email: "contact@apexpharmacy.in", category: "Pharmacy" },
    { name: "=CMD|' /C calc'!A0", phone: "+91 90000 00001", email: "formula@test.in", category: "Small Business" },
  ];
  for (let i = 1; i <= 73; i += 1) {
    bulkRows.push({
      name: `Lead ${i}`,
      phone: `+91 98100 ${String(10000 + i)}`,
      email: `lead${i}@example.com`,
      category: i % 2 === 0 ? "Small Business" : "Personal",
    });
  }

  const importRes = await app.request("/api/v1/admin/leads/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows: bulkRows, skipDuplicates: true }),
  });
  assert.equal(importRes.status, 201);
  const importJson = (await importRes.json()) as {
    data: { imported: number; skippedDuplicates: number; invalidCount: number };
  };
  assert.equal(importJson.data.imported, 74);
  assert.equal(importJson.data.skippedDuplicates, 1);

  // 3. Requesting limit=200 still clamps strictly to MAX_LEADS_PER_PAGE (50)
  const page1Res = await app.request("/api/v1/admin/leads?page=1&limit=200");
  assert.equal(page1Res.status, 200);
  const page1Json = (await page1Res.json()) as {
    data: {
      items: Array<{ id: string }>;
      pagination: { page: number; limit: number; total: number; totalPages: number };
    };
  };
  assert.equal(page1Json.data.pagination.limit, MAX_LEADS_PER_PAGE);
  assert.equal(page1Json.data.items.length, 50);
  assert.equal(page1Json.data.pagination.total, 75);
  assert.equal(page1Json.data.pagination.totalPages, 2);

  // 4. Page 2 returns remaining 25 rows
  const page2Res = await app.request("/api/v1/admin/leads?page=2&limit=50");
  const page2Json = (await page2Res.json()) as { data: { items: Array<unknown> } };
  assert.equal(page2Json.data.items.length, 25);

  // 5. Export escapes leading '=' formula characters cleanly
  const exportRes = await app.request("/api/v1/admin/leads/export?category=Small%20Business");
  assert.equal(exportRes.status, 200);
  const csvText = await exportRes.text();
  assert.ok(csvText.startsWith("name,number,email,category,created_at\n"));
  assert.ok(csvText.includes("'=CMD"));
});
