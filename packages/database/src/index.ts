import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export function createDatabase(databaseUrl: string) {
  if (!databaseUrl.trim()) {
    throw new Error("A Neon DATABASE_URL is required to create the database client.");
  }

  const client = neon(databaseUrl);
  return drizzle({ client, schema });
}

export type Database = ReturnType<typeof createDatabase>;
export * from "./schema";
export * from "./seed-admin-rbac";
export * from "./seed-city";
