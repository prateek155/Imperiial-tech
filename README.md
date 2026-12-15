# Imperiial.tech Platform

Imperiial.tech is a pnpm + Turborepo monorepo. Phase 1 established the Next.js website app, Hono API Worker, shared TypeScript packages, and Neon + Drizzle database connection package. Phase 2 adds the corporate website and design system.

## Requirements

- Node.js 24 or newer
- pnpm 11.25.0 (pinned in the root `package.json`)
- Git

## Local development

Install workspace dependencies and run the web app and API together:

```powershell
pnpm install
pnpm dev
```

The website runs at [http://localhost:3000](http://localhost:3000). The Hono API runs at [http://127.0.0.1:8787](http://127.0.0.1:8787), with its health endpoint at [http://127.0.0.1:8787/api/v1/health](http://127.0.0.1:8787/api/v1/health).

Run one app at a time with `pnpm dev:web` or `pnpm dev:api`. The API health route is independent of Neon and requires no credentials.

For the CMS, apply the committed database migrations and seed the starter corporate content before opening `/admin/website`:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
pnpm --filter @imperiial/database db:migrate
pnpm --filter @imperiial/api cms:seed
```

The seeder is idempotent and only creates missing defaults. Follow [docs/admin-auth.md](docs/admin-auth.md) to provision the first Super Admin.

## Environment variables

Copy the example files for local configuration:

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/api/.dev.vars.example apps/api/.dev.vars
```

- `NEXT_PUBLIC_SITE_URL` sets canonical metadata, sitemap and structured-data URLs. It defaults to `https://imperiial.tech`; the web example sets it to `http://localhost:3000` for local development. Set it to the production domain when building for deployment.
- `NEXT_PUBLIC_API_BASE_URL` points the admin control center to the Hono API. It is set to `http://localhost:8787/api/v1` locally.
- `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID` configure the Firebase Web SDK. These are public Firebase app values, not service-account credentials.
- `DATABASE_URL` is required by admin authentication, migrations and provisioning. It must only be configured for the API and trusted local setup commands.
- `FIREBASE_PROJECT_ID` and `ADMIN_WEB_ORIGIN` in `apps/api/.dev.vars` configure server-side token verification and the exact admin CORS/CSRF origin allowlist. `PUBLIC_WEB_ORIGIN` configures public API and contact form CORS.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_BASE_URL` are optional Worker-only settings for real media uploads. Keep the secret key in a Wrangler secret in deployed environments. Media upload APIs clearly report when R2 is not configured.

Keep `.env.local` and `.dev.vars` out of source control. See [docs/database.md](docs/database.md) for Neon setup, [docs/admin-auth.md](docs/admin-auth.md) for Super Admin provisioning, and [docs/cms.md](docs/cms.md) for the Phase 4 CMS setup and R2 configuration.

## Validation and builds

```powershell
pnpm lint
pnpm typecheck
pnpm build
```

`pnpm build` builds the Hono Worker bundle without deploying it, then builds the Next.js site for Cloudflare with OpenNext. It does not publish either Worker.

OpenNext currently lists App Router, React Server Components, static generation, server rendering and metadata support on Cloudflare Workers. Cloudflare now recommends vinext for new Workers projects, while noting that vinext is in beta; this repository retains the Phase 1 OpenNext adapter. Review the adapter choice before a production launch. See [docs/architecture.md](docs/architecture.md#runtime-and-deployment) for the current runtime notes.

OpenNext warns that Windows support is partial. The API Worker dry-run and the Phase 6 Cloudflare web build completed in this workspace after using a regular writable temp directory and elevated filesystem access; a sandboxed build can fail with `EPERM` while creating `.next` route directories. The root build command may also try to resolve the pinned pnpm version from the registry if it is unavailable locally. Use the project-pinned pnpm version, and run the Cloudflare build from WSL or Linux CI if Windows filesystem errors recur. See [docs/architecture.md](docs/architecture.md#validation-notes).

## Admin Control Center

Phase 3 adds `/admin/login`, `/admin`, and `/admin/dashboard`, a Firebase email/password login with no signup flow, a hashed-token HttpOnly session, DB-backed roles and permissions, the initial role catalog, audit logging, and an interactive one-time Super Admin provisioning script. Apply database migrations and provision the verified Firebase administrator before signing in. See [docs/admin-auth.md](docs/admin-auth.md).

Phase 4 adds the database-backed corporate CMS under `/admin/website`, including homepage and page editors, content managers, media, blog, navigation/footer, SEO, and private contact inquiries. Drafts stay protected; the public Next.js site reads published API content and revalidates every 60 seconds. R2 uploads require optional Worker credentials. See [docs/cms.md](docs/cms.md).

Phase 5 adds the public Startup Hub discovery interface at `/startup-hub`, with district pages, search filters, a directory and a future-facing profile route. Phase 6 integrates a lazy-loaded React Three Fiber city into `/startup-hub/explore`, with selectable districts, reusable building templates, camera controls, company previews, and map/list fallbacks. No startup registry exists in the Phase 1–4 schema and no real or demo companies are shown; read-only discovery endpoints currently report zero published profiles. Registration, owner dashboards and city administration remain future work. See [docs/startup-hub.md](docs/startup-hub.md).

## Website routes

The corporate site includes `/`, `/about`, `/services`, `/products`, `/portfolio`, `/contact`, `/blog`, and published content detail routes. `/startup-hub/explore` includes the interactive city and discovery views. Privacy and Terms links go to clearly marked placeholder pages until approved policy copy is available.

Static data in `apps/web/src/data/` remains as fallback content for existing corporate routes when the API or database is unavailable. Published content comes from the CMS API when configured. The public contact form submits validated requests to the Hono API, which stores them privately in Neon with server-side validation and rate limiting. Inter is self-hosted with Fontsource.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the repository structure, runtime boundaries, package baseline, Cloudflare adapter decision and phase scope. See [docs/database.md](docs/database.md) for database setup.
