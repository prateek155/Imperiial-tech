# Database package

Phase 1 creates `@imperiial/database` as a shared package with Drizzle ORM and Neon's serverless PostgreSQL driver. `createDatabase(databaseUrl)` constructs the Drizzle HTTP client for the Cloudflare Workers runtime.

```ts
import { createDatabase } from "@imperiial/database";

const db = createDatabase(env.DATABASE_URL);
```

The database URL must be supplied through the runtime environment. Never commit a real credential. `DATABASE_URL` is required by protected admin authentication requests and the migration/provisioning commands; the public website and API health check remain independent of Neon.

The Drizzle schema is defined in `src/schema.ts`. The committed migrations create the Phase 3 admin foundation and Phase 4 website CMS tables. Phase 4 includes website pages and settings, navigation, services, products, portfolio projects, blog taxonomy and posts, media metadata, private contact submissions, and SEO metadata. Existing admin users, roles, permissions, sessions, and audit logs are reused. CMS seed content is separate from role provisioning and can be initialized idempotently with `pnpm --filter @imperiial/api cms:seed`.

Set `DATABASE_URL` in the current shell, then apply committed migrations from the repository root:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
pnpm --filter @imperiial/database db:migrate
```

Generate follow-up migrations from the schema with `pnpm --filter @imperiial/database db:generate`; review the SQL and commit it. Phase 4's CMS migration is `drizzle/0001_married_hulk.sql`. Apply production migrations as a deliberate deployment step before deploying API code that depends on the new schema.

For Workers, Cloudflare documents both Neon's serverless driver and Hyperdrive. This phase uses the existing Neon serverless driver with Drizzle's `neon-http` adapter. Re-evaluate Hyperdrive for production if the workload needs Cloudflare-side pooling or lower database connection latency.

Compatibility references: [Cloudflare Workers and Neon](https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/) and [Drizzle's Neon HTTP driver](https://orm.drizzle.team/docs/connect-neon).
