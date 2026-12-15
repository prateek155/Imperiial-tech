# Imperiial.tech architecture

## Phase 1 foundation

The repository is a pnpm workspace orchestrated by Turborepo. Its virtual store uses a short `.pnpm` path with reduced package-folder names to stay within Windows path limits. It has one Next.js App Router application, one Hono API Worker, and shared TypeScript packages. The API and web application have separate deployment configurations and runtime boundaries.

```text
apps/
  web/                 Next.js app, styled with Tailwind CSS
  api/                 Hono API deployed as a Cloudflare Worker
packages/
  database/            Neon serverless driver and Drizzle connection factory
  types/               Shared API and RBAC definitions
docs/
  architecture.md
  database.md
  admin-auth.md
```

The API health route is `GET /api/v1/health`. Its response is intentionally independent of external services so local development and deployment checks do not require credentials.

## Phase 2 corporate website

The Next.js App Router site contains `/`, `/about`, `/services`, `/products`, `/portfolio`, `/contact`, and the public Startup Hub at `/startup-hub`. `/startup-hub/explore` includes the lazy-loaded 3D city with 2D map and list fallbacks. Privacy and Terms are clearly identified placeholder pages until approved copy is available.

Shared layout components live in `apps/web/src/components/`. Repeated copy and cards are kept in `apps/web/src/data/`, while the company name, production URL, contact email and optional social links live in `apps/web/src/config/site.ts`. Per-route metadata uses one helper; `sitemap.ts`, `robots.ts` and Organization/WebSite JSON-LD cover the basic SEO setup. Server Components remain the default. Client components are limited to the responsive menu, contact form and reduced-motion-aware hero ornament.

The public contact form validates with Zod and posts to the Hono API. Phase 4 stores inquiries in Neon and protects submissions with exact-origin checks, a required custom request header, validation, and a per-IP rolling rate limit. The Admin Control Center exposes them only to administrators with inquiry permissions. Email notification delivery is not configured.

## Phase 3 admin access foundation

The admin UI lives at `/admin/login` and `/admin/dashboard`. Firebase email/password authenticates the human; the Hono Worker verifies Firebase ID tokens using `jose`, then exchanges an authorized Firebase UID for an opaque, random, 8-hour session cookie. Only the SHA-256 token hash is stored in Neon. Cookie sessions, admin status, roles, permissions, and audit records are checked server-side. There is no admin signup route.

Drizzle now defines `admin_roles`, `admin_permissions`, `admin_role_permissions`, `admin_users`, `admin_user_roles`, `admin_sessions`, and `admin_audit_logs`. The extra user-role join supports multiple roles; sessions support revocation; the initial-Super-Admin flag has a database-enforced unique partial index. Shared role/permission definitions live in `packages/types`; the initial provisioning command seeds the catalog before assigning `SUPER_ADMIN` to an already-existing, email-verified Firebase account.

The dashboard is protected by a loading/unauthorized state and calls the API for server-derived identity and grants. The Phase 3 future modules remain placeholders except the website CMS added in Phase 4. See [docs/admin-auth.md](admin-auth.md) for the session flow, middleware, setup, environment values, and current limits.

## Phase 4 corporate website CMS

The CMS dashboard and editors are under `/admin/website`. Hono routes mounted at `/api/v1/admin/cms` use the same session middleware, per-route RBAC checks, request-origin protection, and audit log middleware as Phase 3. Zod validates CMS writes. Public-only routes are mounted under `/api/v1/public` and return published content, with SEO and media URLs resolved server-side.

Drizzle adds CMS tables in migration `0001_married_hulk.sql`. Admin and public content lifecycle operations use the existing database connection. Blog post plus tag writes are transactional. Uploaded R2 objects use short-lived SigV4 presigned URLs created with Workers WebCrypto. The API confirms content type, file size and image signature before marking an asset usable, and prevents deleting assets referenced by content or settings. All R2 credentials remain in Worker-only environment bindings.

The website reads published site settings, navigation, homepage sections, pages, services, products, portfolio projects, blog posts, and sitemap entries from the CMS API. Server-side fetches use 60-second Next.js revalidation and the API sends short shared-cache headers. Existing corporate routes retain Phase 2 fallback copy if the API/database is unavailable. New pages and service/product/portfolio/blog detail routes require a reachable public API.

See [docs/cms.md](cms.md) for migration, seeding, API paths, R2 configuration, cache behavior and module limits.

## Runtime and deployment

- The web app runs locally with Next.js and is configured for Cloudflare Workers through `@opennextjs/cloudflare` and Wrangler. Its dev and production commands select Next.js's supported Webpack compiler because Turbopack's PostCSS child process requires local TCP sockets, which this managed build sandbox blocks.
- The API runs on its own Worker with Wrangler. Production domain routing for `imperiial.tech/api/*` still needs to be added in the Cloudflare account.
- Neon access uses `@neondatabase/serverless` with Drizzle's HTTP adapter. The URL is provided at runtime and is never placed in source control.
- No Cloudflare or Neon account resources are provisioned by this repository setup.

Cloudflare currently recommends vinext for new Next.js Workers projects. The Phase 1 project established OpenNext as its initial adapter, so this phase keeps that stack. Cloudflare's current OpenNext guide lists App Router, React Server Components, SSR, SSG, metadata and route handlers as supported. The site uses App Router metadata and mostly static Server Components; the only animation is inside a small client component. Motion's current React docs also cover the Next.js App Router. Revisit the adapter choice before production deployment because vinext is now Cloudflare's recommended path and is still described as beta. See the [Cloudflare OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) for the current support matrix.

## Current package baseline

Versions were checked on 13 December 2026. Root package manifests use compatible version ranges and `pnpm-lock.yaml` records the resolved dependency graph after installation.

| Package | Version |
| --- | ---: |
| Node.js runtime | 25.9.0 installed; project requires 24+ |
| pnpm | 11.25.0 (installed here; pnpm 12.29.0 is the current stable release) |
| Next.js / eslint-config-next | 16.5.1 |
| React / React DOM | 19.3.1 | 
| Tailwind CSS / PostCSS integration | 4.3.5 |
| Hono | 5.0.2 |
| TypeScript | 6.0.3 (latest supported by the current Next.js ESLint stack) |
| ESLint | 10.17.0 |
| Turborepo | 2.11.14 |
| Wrangler | 4.173.1 |
| OpenNext Cloudflare | 1.21.0 |
| Drizzle ORM | 0.45.4 |
| Drizzle Kit | 0.31.11 |
| Neon serverless driver | 1.2.2 |
| Firebase JS SDK | 13.5.0 |
| `jose` | 6.3.1 |
| `tsx` | 4.23.15 |
| Lucide React | 1.91.0 |
| Motion for React (`motion`) | 15.0.2 |
| Three.js | 0.187.0 |
| React Three Fiber | 9.8.2 |
| Drei | 10.7.9 |
| `@types/three` | 0.187.0 |
| Zod | 4.6.7 |
| Inter Variable (Fontsource) | 5.3.2 |

The packages are open source. Most are MIT-licensed; TypeScript is Apache-2.0, Lucide is ISC, and Inter Variable is OFL-1.1. Cloudflare Workers and Neon have free plans with usage limits; free use is not unlimited. Current published limits include 100,000 Worker requests per day and a 10 ms CPU limit per invocation on Workers Free. Neon Free currently provides 100 CU-hours and 1 GB storage per project. Review provider pricing and terms before production use.

TypeScript 7.0.2 is the latest stable release, but the current `typescript-eslint` release bundled by `eslint-config-next` declares support through TypeScript 6.0.x (`<6.1.0`) and fails on TypeScript 7. The foundation therefore uses TypeScript 6.0.3, the latest compatible stable release, and can move to TypeScript 7 after the lint stack adds support.

The workspace pins pnpm 11.25.0 because that is the package manager available and usable in this environment. pnpm 12.29.0 is newer, but its bundled Windows executable did not start in this managed environment, so the pin should be upgraded after it can be validated on a normal workstation.

## Local development

Run `pnpm dev` at the repository root to start the web app and API in parallel. The web app is at `http://localhost:3000`; the API is at `http://127.0.0.1:8787`. `pnpm dev:web` and `pnpm dev:api` start one app at a time. To use the CMS and contact submissions, set `DATABASE_URL`, apply the migrations, and run the idempotent CMS seeder.

Copy `apps/web/.env.example` to `apps/web/.env.local` and `apps/api/.dev.vars.example` to `apps/api/.dev.vars` when local environment values are needed. The API health endpoint works without a Neon project. For public CMS content, admin CMS operations, and contact submissions, a migrated Neon database is required. R2 is optional and media operations return a configuration error until Worker-only R2 values are set.

## Current boundaries

The Phase 4 CMS and Phase 6 public city renderer are available. Startup registration, owner dashboards, admin city editing, startup management, analytics, admin user/role management, scheduled publishing, and email notifications remain out of scope. Additional administrators still require the trusted provisioning process. Firebase ID-token revocation is not checked on each API request; admin sessions are independently revocable and expire after eight hours. The corporate website's Privacy and Terms pages remain clearly labeled placeholders. Verify social handles and production origins before launch.

## Phases 5–6 Startup Hub and city

The public discovery experience lives at `/startup-hub`, `/startup-hub/explore`, `/startup-hub/startups`, `/startup-hub/district/[slug]`, and the prepared `/startup/[slug]` profile route. A typed six-district catalog feeds the 3D renderer, map, district pages, filters and sitemap. Search, industry/district/verification filters, sorting, paging and the 3D/map/list views use the same directory state. The 3D renderer is dynamically imported client-side, and its GLB landmark is served as a static OpenNext asset. Renderer code consumes typed district and building placements separately from public startup data.

The existing database has no startup or city-district tables. Phases 5–6 add no database migration, do not reuse unrelated CMS content as companies, and return an honest empty directory until a trusted workflow publishes approved profiles. The city contains generic architectural templates only; there are no allocated or fictional startup buildings. The shared public startup type supports an optional typed city placement so a later database-backed workflow can publish company buildings without changing the renderer. Hono validates public query parameters with Zod and responds only with the typed public profile shape; there are no owner/contact fields. Registration, ownership management and district administration remain out of scope. See [docs/startup-hub.md](startup-hub.md).

## Validation notes

Validation details for the CMS update are recorded in the completion report for this phase. A live Neon, Firebase, R2 or Cloudflare deployment check requires account configuration. A Wrangler local server may not be smoke-tested over loopback in restricted environments.

Earlier Phase 4 validation established passing lint, typecheck, API tests and Worker dry-run. In Phase 6 the API tests remain passing; the complete current lint/typecheck/build results are recorded in the Phase 6 completion report. The Next.js production build has previously failed with `EPERM` while creating generated route directories under `apps/web/.next` in this OneDrive-backed Windows workspace. OpenNext warns that Windows support is partial. Re-run the Cloudflare production build from WSL or Linux CI if that filesystem issue recurs. Live Neon, Firebase, R2 and published startup data require project configuration. See [docs/startup-hub.md](startup-hub.md#verification-and-limits).

## Phases 8–9 Owner Onboarding & Production Readiness

- **Owner Authentication & Portal (`/startup-hub/portal`):** Requires verified Firebase emails (`identity.emailVerified === true`), checks `websiteSettings.key = "system"` (`allowOwnerRegistrations`), applies distributed rate limiting (`owner-login` and `owner-register`), stores SHA-256 opaque session tokens with `__Host-imperiial_owner_session` cookies, supports owner-scoped R2 raster image uploads (5 MB max, signature verified), transactionally handles `AVAILABLE -> PENDING_APPROVAL` plot requests, and stages building customization in `city_buildings.customConfig.pendingReview` for admin review (`/api/v1/admin/startups/:id/building-review`).
- **Dynamic City & Custom GLB Rendering:** `StartupCityBuildingMesh` loads `.glb`/`.gltf` `modelUrl`s via Drei `useGLTF` inside a suspense + error boundary and falls back cleanly to procedural buildings. District discovery (`/api/v1/public/startups/districts/:slug` and `/startup-hub/district/[slug]`) resolves districts dynamically from PostgreSQL.
- **Security Headers & Same-Site Production Routing:** `apps/web/next.config.ts` and `apps/api/src/index.ts` emit `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`. `wrangler.jsonc` documents same-site production routing (`imperiial.tech/api/*` -> `imperiial-api`, `imperiial.tech/*` -> `imperiial-web`) and requires binding `RATE_LIMIT_KV` or `RATE_LIMITER` plus `DATABASE_URL`, `FIREBASE_PROJECT_ID`, and R2 secrets in Cloudflare before production traffic.
