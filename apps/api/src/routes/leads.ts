import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { leads, type Database } from "@imperiial/database";
import type { AdminPermissionKey } from "@imperiial/types";
import type { ApiEnv } from "../env";
import { auditAdminRequest, getDatabase, requireAdmin, requirePermission } from "../lib/admin-access";
import { validateEmailAddress } from "../lib/email/email-validation";
import { jsonError, parseJsonBody } from "../lib/http";

export const MAX_LEADS_PER_PAGE = 50;
const MAX_IMPORT_BATCH_SIZE = 5000;
const INSERT_CHUNK_SIZE = 250;
const MAX_EXPORT_ROWS = 50000;

let tableEnsurePromise: Promise<void> | null = null;

async function ensureLeadsTable(database: Database): Promise<void> {
  const exec = (database as unknown as { execute?: (query: unknown) => Promise<unknown> }).execute;
  if (typeof exec !== "function") return;
  if (!tableEnsurePromise) {
    tableEnsurePromise = (async () => {
      await database.execute(sql`
        CREATE TABLE IF NOT EXISTS "leads" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "name" varchar(160) NOT NULL,
          "phone" varchar(40) DEFAULT '' NOT NULL,
          "email" varchar(320) DEFAULT '' NOT NULL,
          "category" varchar(120) DEFAULT 'General' NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await database.execute(
        sql`CREATE INDEX IF NOT EXISTS "leads_category_created_idx" ON "leads" USING btree ("category","created_at");`,
      );
      await database.execute(
        sql`CREATE INDEX IF NOT EXISTS "leads_created_idx" ON "leads" USING btree ("created_at");`,
      );
    })().catch((err) => {
      tableEnsurePromise = null;
      throw err;
    });
  }
  await tableEnsurePromise;
}

const cleanPhoneSchema = z
  .string()
  .trim()
  .max(40, "Phone number must be 40 characters or fewer.")
  .optional()
  .default("")
  .refine((v) => !v || /^[0-9+\-\s().]{5,40}$/.test(v), "Enter a valid phone number.");

const cleanEmailSchema = z
  .string()
  .trim()
  .max(254, "Email must be 254 characters or fewer.")
  .optional()
  .default("")
  .refine((v) => !v || validateEmailAddress(v) !== null, "Enter a valid email address.")
  .transform((v) => (v ? v.toLowerCase() : ""));

export const leadInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required.").max(160),
    phone: cleanPhoneSchema,
    email: cleanEmailSchema,
    category: z.string().trim().min(1, "Category is required.").max(120),
  })
  .strict()
  .refine((data) => Boolean(data.phone || data.email), {
    message: "Provide at least a phone number or an email address.",
    path: ["phone"],
  });

const leadPatchSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required.").max(160).optional(),
    phone: cleanPhoneSchema.optional(),
    email: cleanEmailSchema.optional(),
    category: z.string().trim().min(1, "Category is required.").max(120).optional(),
  })
  .strict();

const bulkImportSchema = z
  .object({
    rows: z
      .array(
        z.object({
          name: z.unknown(),
          phone: z.unknown().optional(),
          email: z.unknown().optional(),
          category: z.unknown().optional(),
        }),
      )
      .min(1, "Provide at least one row to import.")
      .max(MAX_IMPORT_BATCH_SIZE, `Maximum ${MAX_IMPORT_BATCH_SIZE} rows per upload chunk.`),
    defaultCategory: z.string().trim().min(1).max(120).optional().default("General"),
    skipDuplicates: z.boolean().optional().default(true),
  })
  .strict();

function csvEscapeCell(raw: string): string {
  const str = String(raw ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(",") || safe.includes('"')) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function normalizePhoneKey(phone: string): string {
  return phone.replace(/[^\d+]/g, "");
}

function buildLeadFilters(category: string, search: string): SQL[] {
  const filters: SQL[] = [];
  const trimmedCategory = category.trim();
  if (trimmedCategory && trimmedCategory.toLowerCase() !== "all") {
    filters.push(eq(leads.category, trimmedCategory));
  }
  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    const searchExpr = or(
      ilike(leads.name, pattern),
      ilike(leads.phone, pattern),
      ilike(leads.email, pattern),
      ilike(leads.category, pattern),
    );
    if (searchExpr) filters.push(searchExpr);
  }
  return filters;
}

export type LeadsRouteDeps = {
  getDb?: (context: Context<ApiEnv>) => Database;
  requireAdminMiddleware?: MiddlewareHandler<ApiEnv>;
  auditMiddleware?: MiddlewareHandler<ApiEnv>;
  requirePermissionMiddleware?: (permission: AdminPermissionKey) => MiddlewareHandler<ApiEnv>;
};

export function createLeadsRoutes(deps: LeadsRouteDeps = {}) {
  const resolveDb = deps.getDb ?? ((context: Context<ApiEnv>) => getDatabase(context.env));
  const guardAdmin = deps.requireAdminMiddleware ?? requireAdmin;
  const guardAudit = deps.auditMiddleware ?? auditAdminRequest;
  const guardPermission = deps.requirePermissionMiddleware ?? requirePermission;

  const routes = new Hono<ApiEnv>();

  routes.get("/", guardAdmin, guardPermission("inquiries.read"), async (context) => {
    const rawPage = Number(context.req.query("page") ?? "1");
    const rawLimit = Number(context.req.query("limit") ?? String(MAX_LEADS_PER_PAGE));
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(MAX_LEADS_PER_PAGE, Math.floor(rawLimit)) : MAX_LEADS_PER_PAGE;
    const category = context.req.query("category") ?? "all";
    const search = context.req.query("search") ?? "";

    try {
      const database = resolveDb(context);
      await ensureLeadsTable(database);
      const filters = buildLeadFilters(category, search);
      const whereClause = filters.length ? and(...filters) : undefined;

      const [totalRow] = await database
        .select({ value: count() })
        .from(leads)
        .where(whereClause);

      const total = Number(totalRow?.value ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const safePage = Math.min(page, totalPages);
      const offset = (safePage - 1) * limit;

      const items = await database
        .select()
        .from(leads)
        .where(whereClause)
        .orderBy(desc(leads.createdAt), desc(leads.id))
        .limit(limit)
        .offset(offset);

      const categoryCounts = await database
        .select({ category: leads.category, count: count() })
        .from(leads)
        .groupBy(leads.category)
        .orderBy(desc(count()));

      return context.json({
        success: true as const,
        data: {
          items: items.map((row) => ({
            id: row.id,
            name: row.name,
            phone: row.phone,
            email: row.email,
            category: row.category,
            createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
            updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
          })),
          pagination: {
            page: safePage,
            limit,
            total,
            totalPages,
          },
          categories: categoryCounts.map((c) => ({
            category: c.category,
            count: Number(c.count ?? 0),
          })),
        },
      });
    } catch {
      return jsonError(context, "LEADS_UNAVAILABLE", "Leads could not be loaded right now.", 503);
    }
  });

  routes.post("/", guardAdmin, guardAudit, guardPermission("inquiries.manage"), async (context) => {
    const parsed = await parseJsonBody(context, leadInputSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const database = resolveDb(context);
      await ensureLeadsTable(database);
      const [created] = await database
        .insert(leads)
        .values({
          name: parsed.data.name,
          phone: parsed.data.phone,
          email: parsed.data.email,
          category: parsed.data.category,
        })
        .returning();

      return context.json({ success: true as const, data: created }, 201);
    } catch {
      return jsonError(context, "CREATE_FAILED", "Lead could not be saved.", 400);
    }
  });

  routes.post("/import", guardAdmin, guardAudit, guardPermission("inquiries.manage"), async (context) => {
    const parsed = await parseJsonBody(context, bulkImportSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const database = resolveDb(context);
      await ensureLeadsTable(database);
      const { rows, defaultCategory, skipDuplicates } = parsed.data;

      const validCandidates: Array<{ name: string; phone: string; email: string; category: string }> = [];
      const errors: string[] = [];
      let invalidCount = 0;

      for (let i = 0; i < rows.length; i += 1) {
        const raw = rows[i];
        const candidate = {
          name: typeof raw?.name === "string" || typeof raw?.name === "number" ? String(raw.name) : "",
          phone: typeof raw?.phone === "string" || typeof raw?.phone === "number" ? String(raw.phone) : "",
          email: typeof raw?.email === "string" ? raw.email : "",
          category:
            typeof raw?.category === "string" && raw.category.trim()
              ? raw.category
              : defaultCategory,
        };
        const checked = leadInputSchema.safeParse(candidate);
        if (!checked.success) {
          invalidCount += 1;
          if (errors.length < 25) {
            errors.push(`Row ${i + 1}: ${checked.error.issues[0]?.message ?? "Invalid lead data"}`);
          }
          continue;
        }
        validCandidates.push(checked.data);
      }

      let skippedDuplicates = 0;
      let toInsert = validCandidates;

      if (skipDuplicates && validCandidates.length > 0) {
        const existingPhones = new Set<string>();
        const existingEmails = new Set<string>();

        const incomingPhones = Array.from(new Set(validCandidates.map((r) => r.phone).filter(Boolean)));
        const incomingEmails = Array.from(new Set(validCandidates.map((r) => r.email).filter(Boolean)));

        for (let i = 0; i < incomingPhones.length; i += 500) {
          const slice = incomingPhones.slice(i, i + 500);
          const found = await database
            .select({ phone: leads.phone })
            .from(leads)
            .where(inArray(leads.phone, slice));
          for (const row of found) {
            const norm = normalizePhoneKey(row.phone);
            if (norm) existingPhones.add(norm);
          }
        }

        for (let i = 0; i < incomingEmails.length; i += 500) {
          const slice = incomingEmails.slice(i, i + 500);
          const found = await database
            .select({ email: leads.email })
            .from(leads)
            .where(inArray(leads.email, slice));
          for (const row of found) {
            if (row.email) existingEmails.add(row.email.toLowerCase());
          }
        }

        const deduped: typeof validCandidates = [];
        for (const item of validCandidates) {
          const normPhone = item.phone ? normalizePhoneKey(item.phone) : "";
          const normEmail = item.email ? item.email.toLowerCase() : "";
          const dupPhone = Boolean(normPhone && existingPhones.has(normPhone));
          const dupEmail = Boolean(normEmail && existingEmails.has(normEmail));
          if (dupPhone || dupEmail) {
            skippedDuplicates += 1;
            continue;
          }
          if (normPhone) existingPhones.add(normPhone);
          if (normEmail) existingEmails.add(normEmail);
          deduped.push(item);
        }
        toInsert = deduped;
      }

      let imported = 0;
      for (let i = 0; i < toInsert.length; i += INSERT_CHUNK_SIZE) {
        const chunk = toInsert.slice(i, i + INSERT_CHUNK_SIZE);
        await database.insert(leads).values(chunk);
        imported += chunk.length;
      }

      return context.json(
        {
          success: true as const,
          data: {
            imported,
            skippedDuplicates,
            invalidCount,
            totalReceived: rows.length,
            errors,
          },
        },
        201,
      );
    } catch {
      return jsonError(context, "IMPORT_FAILED", "Bulk lead import failed. Please retry in smaller batches.", 400);
    }
  });

  routes.get("/export", guardAdmin, guardPermission("inquiries.read"), async (context) => {
    const category = context.req.query("category") ?? "all";
    const search = context.req.query("search") ?? "";

    try {
      const database = resolveDb(context);
      await ensureLeadsTable(database);
      const filters = buildLeadFilters(category, search);
      const whereClause = filters.length ? and(...filters) : undefined;

      const rows = await database
        .select({
          name: leads.name,
          phone: leads.phone,
          email: leads.email,
          category: leads.category,
          createdAt: leads.createdAt,
        })
        .from(leads)
        .where(whereClause)
        .orderBy(desc(leads.createdAt))
        .limit(MAX_EXPORT_ROWS);

      const lines = ["name,number,email,category,created_at"];
      for (const row of rows) {
        const dateStr = row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? "");
        lines.push(
          [
            csvEscapeCell(row.name),
            csvEscapeCell(row.phone),
            csvEscapeCell(row.email),
            csvEscapeCell(row.category),
            csvEscapeCell(dateStr),
          ].join(","),
        );
      }

      const dateTag = new Date().toISOString().slice(0, 10);
      context.header("Content-Type", "text/csv; charset=utf-8");
      context.header("Content-Disposition", `attachment; filename="imperiial-leads-${dateTag}.csv"`);
      context.header("Cache-Control", "no-store");
      return context.body(lines.join("\n"));
    } catch {
      return jsonError(context, "EXPORT_FAILED", "Leads export could not be generated.", 503);
    }
  });

  routes.patch("/:id", guardAdmin, guardAudit, guardPermission("inquiries.manage"), async (context) => {
    const idParsed = z.string().uuid().safeParse(context.req.param("id"));
    if (!idParsed.success) return jsonError(context, "INVALID_ID", "Lead identifier is invalid.");

    const parsed = await parseJsonBody(context, leadPatchSchema);
    if ("response" in parsed) return parsed.response;
    if (Object.keys(parsed.data).length === 0) {
      return jsonError(context, "EMPTY_UPDATE", "Provide at least one field to update.");
    }

    try {
      const database = resolveDb(context);
      await ensureLeadsTable(database);
      const [existing] = await database.select().from(leads).where(eq(leads.id, idParsed.data)).limit(1);
      if (!existing) return jsonError(context, "NOT_FOUND", "Lead not found.", 404);

      const nextPhone = parsed.data.phone ?? existing.phone;
      const nextEmail = parsed.data.email ?? existing.email;
      if (!nextPhone && !nextEmail) {
        return jsonError(context, "VALIDATION_ERROR", "Provide at least a phone number or an email address.");
      }

      const [updated] = await database
        .update(leads)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(leads.id, existing.id))
        .returning();

      return context.json({ success: true as const, data: updated });
    } catch {
      return jsonError(context, "UPDATE_FAILED", "Lead could not be updated.", 400);
    }
  });

  routes.delete("/:id", guardAdmin, guardAudit, guardPermission("inquiries.manage"), async (context) => {
    const idParsed = z.string().uuid().safeParse(context.req.param("id"));
    if (!idParsed.success) return jsonError(context, "INVALID_ID", "Lead identifier is invalid.");

    try {
      const database = resolveDb(context);
      await ensureLeadsTable(database);
      const [deleted] = await database
        .delete(leads)
        .where(eq(leads.id, idParsed.data))
        .returning({ id: leads.id });
      if (!deleted) return jsonError(context, "NOT_FOUND", "Lead not found.", 404);
      return context.json({ success: true as const, data: deleted });
    } catch {
      return jsonError(context, "DELETE_FAILED", "Lead could not be deleted.", 400);
    }
  });

  return routes;
}

export const leadsAdminRoutes = createLeadsRoutes();
