import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

type DatabaseInstance = ReturnType<typeof createPoolDatabase>;
const nodeDatabases = new Map<string, DatabaseInstance>();

function createPoolDatabase(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  return drizzle({ client: pool, schema });
}

function canReuseNodePool(): boolean {
  const runtime = globalThis as {
    caches?: unknown;
    process?: { versions?: { node?: string } };
  };
  return Boolean(runtime.process?.versions?.node) && typeof runtime.caches === "undefined";
}

export function createDatabase(databaseUrl: string) {
  if (!databaseUrl.trim()) {
    throw new Error("A Neon DATABASE_URL is required to create the database client.");
  }

  if (canReuseNodePool()) {
    const existing = nodeDatabases.get(databaseUrl);
    if (existing) return existing;
    const created = createPoolDatabase(databaseUrl);
    nodeDatabases.set(databaseUrl, created);
    return created;
  }

  return createPoolDatabase(databaseUrl);
}

export type Database = ReturnType<typeof createDatabase>;
export * from "./schema";
export * from "./seed-admin-rbac";
export * from "./seed-city";
