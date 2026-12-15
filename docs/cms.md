# Website CMS (Phase 4)

Phase 4 adds a database-backed corporate website CMS to the existing Admin Control Center. The UI lives under `/admin/website`; the API uses the existing Hono Worker, Firebase-backed admin session, Neon database, Drizzle schema, Zod validation, and Phase 3 permissions. This phase does not add Startup Hub product features.

## Setup

1. Configure the API and web environment examples. Admin sign-in still requires the Phase 3 Firebase and Super Admin provisioning steps in [admin-auth.md](admin-auth.md).
2. Apply the committed migrations, including `packages/database/drizzle/0001_married_hulk.sql`:

   ```powershell
   $env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   pnpm --filter @imperiial/database db:migrate
   ```

3. Seed the initial corporate content. The script is idempotent and preserves existing records:

   ```powershell
   pnpm --filter @imperiial/api cms:seed
   ```

4. Start the workspace using `pnpm dev`. The API runs at `http://127.0.0.1:8787`, and the site runs at `http://localhost:3000`.

The CMS dashboard and public API need a reachable Neon `DATABASE_URL`. Without it, the CMS reports an unavailable state and the public site uses its existing static fallbacks. Apply migrations before deploying API code that reads the Phase 4 tables.

## Storage model

The CMS adds `website_pages`, `website_settings`, navigation menus/items, services, products, portfolio projects, blog categories/tags/posts and their join table, media assets, contact submissions, and SEO metadata. Existing admin users and audit logs are reused. Sections are stored as ordered JSON objects in `website_pages.sections`; there is no separate section table, so one page draft is saved atomically and the schema does not store the same section copy twice.

CMS mutations are authenticated and permission-checked server-side. Draft content is only returned by protected admin endpoints. Public endpoints return published content. Page-specific SEO uses a resource type and validated content ID. Blog author identity is assigned from the authenticated admin account. Content removal is soft-deleted, and essential seeded website routes cannot be deleted or renamed.

## CMS areas

- Website dashboard: database counts and recent content changes.
- Homepage: draft/published section settings, ordering, visibility, copy, imagery, calls to action, and selected service/product IDs.
- Pages, services, products, portfolio, and blog: draft lifecycle, media references, ordering, taxonomy, and safe Markdown for blog copy.
- Navigation/footer: links are ordered, site-relative or HTTPS, and external links are explicitly marked. Footer columns refer to footer navigation item IDs.
- SEO: published site defaults plus page-specific title, description, canonical URL, robots directive, and Open Graph media.
- Media library: images up to 10 MiB, MIME signature checks, expiring R2 upload URLs, asset metadata and in-use deletion protection.
- Contact inquiries: private database records, status/read management and internal notes. No email provider is configured, so the module does not claim to send notifications.

## Cloudflare R2

R2 storage is optional. Configure all of the following in the API Worker environment to enable upload, verification, public URL display, and deletion:

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_BASE_URL` (an HTTPS public bucket/custom-domain base URL)

Keep the secret access key in Wrangler secrets for deployed Workers; never set an R2 credential in a `NEXT_PUBLIC_*` variable. For local development, the values can be added to the ignored `apps/api/.dev.vars` file. The browser uploads directly to R2 using a short-lived signed `PUT`; the API verifies the object with a ranged request and checks its declared size, MIME type and image signature. If R2 is not configured, the API returns `R2_NOT_CONFIGURED`; it does not create fake upload success records.

Configure the R2 bucket's CORS policy to allow the exact website origins, `PUT` (and `GET` if browser inspection is needed), and the `Content-Type` request header. Add the production origin and `http://localhost:3000` only when each origin is actually used. The bucket/custom domain must permit public object reads for the configured public media URLs. Keep object writes private to signed URLs.

## Content API

Authenticated endpoints are mounted under `/api/v1/admin/cms`:

- `GET /dashboard`
- `GET|PUT /homepage`, `POST /homepage/publish`
- CRUD/publish routes at `/content/pages`, `/content/services`, `/content/products`, `/content/portfolio`, and `/content/blog`
- `GET|POST|PATCH|DELETE /navigation` and `PUT /navigation/footer`
- `GET|PUT /seo`, `POST /seo/publish`, `PUT /seo/page`
- Blog taxonomy routes at `/blog/taxonomy`
- Media routes at `/media`
- Private inquiry routes at `/inquiries`

Public published-only endpoints are mounted under `/api/v1/public`: `/site`, `/pages/:slug`, `/content/:resource`, `/content/:resource/:slug`, `/blog/:slug`, and `/seo/sitemap`. They have short shared-cache headers. The Next.js site revalidates API content every 60 seconds and retains static fallbacks for the Phase 2 corporate pages. New pages and content detail routes are generated from published API records without a site deployment. Sitemap entries include only published, indexable content; `robots.txt` respects the published sitemap setting.

## Limitations

- The content page editor uses a reusable section list backed by JSON fields and a preview rather than a drag-and-drop page builder.
- Blog author is the authenticated admin's display name; a separate editorial author directory is not included.
- Scheduled publishing and email notifications are not configured.
- Real Neon, Firebase, R2 and Cloudflare deployment credentials are account-specific and are not included in source control. Integration checks against those services require project credentials.
- Static corporate fallbacks keep existing public routes available during API/database outages. New database-only pages need the API to be reachable to render.
