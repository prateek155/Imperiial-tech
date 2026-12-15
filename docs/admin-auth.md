# Admin authentication and authorization

Phase 3 adds the authentication boundary for the Imperiial.tech Control Center. The CMS, blog editing, Startup Hub workflows, city allocation, analytics, and administrator management interfaces are not implemented in this phase.

## Authentication flow

1. An administrator signs in at `/admin/login` with Firebase email and password. There is no signup screen or public admin-registration API.
2. Firebase runs in memory only in the browser. The frontend sends the short-lived Firebase ID token to `POST /api/v1/admin/auth/session` over HTTPS in production.
3. The Hono Worker verifies the token signature, RS256 algorithm, Firebase project audience and issuer, expiry, issue time, subject, authentication time, and verified email. It then requires a matching active `admin_users` record keyed by Firebase UID and verified email.
4. The API generates a random 256-bit session token and stores only its SHA-256 hash in Neon. It sends the token as an HttpOnly, SameSite=Lax cookie. HTTPS uses a `__Host-` cookie with Secure and Path=/; local HTTP uses a development cookie name.
5. `GET /api/v1/admin/auth/me` validates the cookie against the live session and active admin record, then loads role and permission grants from PostgreSQL. The 8-hour session has a fixed expiry and can be revoked immediately by logout or by revoking its database row.

The browser never stores a Firebase refresh token or the admin session token in local storage. “Remember me” is intentionally absent. Admin requests that change state must come from the configured website origin, include `X-Admin-Request: 1`, and use JSON. The API permits credentials only for `ADMIN_WEB_ORIGIN`; do not use wildcard CORS.

## Database and role catalog

The Drizzle schema is in `packages/database/src/schema.ts`; the initial migration is in `packages/database/drizzle/`. It creates these tables:

- `admin_roles`, `admin_permissions`, `admin_role_permissions`
- `admin_users`, `admin_user_roles`
- `admin_sessions`, `admin_audit_logs`

`admin_users.firebase_uid` is the unique Firebase identity link. No password, refresh token, or Firebase service-account secret is stored in PostgreSQL. `is_initial_super_admin` has a partial unique index so PostgreSQL prevents a second bootstrap Super Admin, including in concurrent provisioning attempts. The assignment model supports multiple roles per administrator.

Role and permission definitions are shared in `packages/types/src/admin-access.ts`. `seedAdminRbac()` idempotently inserts the six initial system roles, 31 permissions, and role grants. The provisioning script runs this seed after migrations. Server middleware reads grants from the database on every protected request; browser-supplied roles and permissions are ignored.

Available server middleware and helpers are in `apps/api/src/lib/admin-access.ts`:

- `requireAdmin` validates the opaque cookie, stored session hash, expiry, revocation, and active admin status.
- `requirePermission("permission.key")` checks database-derived permission values for the current principal.
- `auditAdminRequest` writes a `PENDING` audit record before a protected handler runs and records its result after completion. If it cannot create the audit record, it returns 503 without running the handler.

Use them in that order for future protected module routes: `requireAdmin`, `auditAdminRequest`, then `requirePermission("...your.permission...")`, followed by the handler. Continue checking permissions in the API for every read or mutation, even when the UI hides an entry. The dashboard sidebar only uses permissions as a presentation filter.

The initial role grants are:

| Role | Initial grant |
| --- | --- |
| `SUPER_ADMIN` | Every current permission; includes admin and role management |
| `WEBSITE_ADMIN` | Website, page, service, product, portfolio, and media management |
| `STARTUP_MODERATOR` | Startup profiles/applications and verification review |
| `CITY_MANAGER` | City districts and building allocation |
| `CONTENT_MANAGER` | Website content, blog, and media management |
| `ANALYST` | Dashboard and read-only analytics |

## Local setup

1. Create a Firebase project and a Firebase Web app. Enable Email/Password authentication. Create the initial administrator account yourself through the Firebase Console, and verify its email address. Do not enable a public admin signup route. An unprovisioned Firebase user is rejected by the API.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and set the four `NEXT_PUBLIC_FIREBASE_*` values from the Firebase Web app settings. Keep `NEXT_PUBLIC_API_BASE_URL` as `http://localhost:8787/api/v1` for local work.
3. Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars`. Set the same Firebase project ID, your Neon `DATABASE_URL`, and `ADMIN_WEB_ORIGIN=http://localhost:3000`.
4. Run the migration from the repository root in PowerShell, with `DATABASE_URL` set in the current terminal:

   ```powershell
   $env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   pnpm --filter @imperiial/database db:migrate
   ```

5. Provision the first Super Admin from an interactive PowerShell terminal. The API key is the Firebase Web API key; it is a public project identifier, not a service-account secret. The script asks for the email and password with password input masked, exchanges them with Firebase over HTTPS, verifies the returned signed token and verified email, and assigns `SUPER_ADMIN` through the unique bootstrap path. It never prints or stores the password or Firebase token.

   ```powershell
   $env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
   $env:FIREBASE_PROJECT_ID = "your-firebase-project-id"
   $env:FIREBASE_WEB_API_KEY = "your-firebase-web-api-key"
   pnpm --filter @imperiial/api provision:super-admin
   ```

6. Start local development with `pnpm dev`. Open [http://localhost:3000/admin/login](http://localhost:3000/admin/login). The API is at [http://localhost:8787](http://localhost:8787).

The provisioning command can be run again safely for the same initial account if its database role assignment needs repair. It refuses a different Firebase UID/email once the initial Super Admin exists. Assigning additional admins or changing roles is intentionally left for a later phase; do that only through an explicitly trusted operator process until the role-management API exists.

## Environment values

| Variable | Where | Required for | Secret? |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Web build/runtime | Firebase email/password sign-in | No; public Firebase Web config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Web build/runtime | Firebase client initialization | No |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Web build/runtime | Firebase client initialization | No |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Web build/runtime | Firebase client initialization | No |
| `NEXT_PUBLIC_API_BASE_URL` | Web build/runtime | Calls to the Hono API | No |
| `DATABASE_URL` | API Worker and local migration/provisioning command | Neon access | Yes |
| `FIREBASE_PROJECT_ID` | API Worker and provisioning terminal | Server-side ID token audience/issuer checks | No |
| `ADMIN_WEB_ORIGIN` | API Worker | Exact CORS and mutation-origin allowlist | No |
| `FIREBASE_WEB_API_KEY` | Provisioning terminal only | Firebase password sign-in during bootstrap | No; public Firebase Web config |

In production, use Cloudflare secrets/vars for the Worker environment and the deployment platform's environment configuration for the Next.js public Firebase values. Route `/api/v1` on the same site (or a same-site subdomain) so the Lax cookie works. Set `ADMIN_WEB_ORIGIN` to the exact production origin, for example `https://imperiial.tech`; set the web API base to the deployed API route. HTTPS is required in production. Keep `DATABASE_URL` out of the browser bundle and out of committed files.

## Current endpoints and limits

- `GET /api/v1/health` remains public and independent of Neon.
- `POST /api/v1/admin/auth/session` exchanges a verified Firebase ID token for an admin session.
- `GET /api/v1/admin/auth/me` returns the authenticated administrator and DB-derived access grants.
- `POST /api/v1/admin/auth/logout` revokes the current session and clears its cookie.

The module names in the sidebar are placeholders only; they do not have management pages or data APIs yet. Firebase ID token revocation is not queried on every request; the local admin session is independently revocable and expires after eight hours. Suspend the `admin_users` record or revoke active `admin_sessions` to cut off access immediately. Initial Super Admin setup requires a Firebase Email/Password account without an additional Firebase MFA challenge; the application sign-in flow requested for this phase is email/password. Add a supported MFA flow before requiring MFA for bootstrap accounts.

## Compatibility and references

Package versions were checked 13 December 2026: Firebase JS SDK 13.5.0, `jose` 6.3.1, Drizzle Kit 0.31.11 (stable; the 1.0 line is still a release candidate), and `tsx` 4.23.15. `jose` uses Web Crypto and Fetch APIs and documents Cloudflare Workers compatibility. Firebase Admin Node SDK is not used in the Worker.

- [Firebase ID token verification claims and keys](https://firebase.google.com/docs/auth/admin/verify-id-tokens?hl=en)
- [Firebase Web Auth persistence options](https://firebase.google.com/docs/auth/web/auth-state-persistence?hl=en)
- [Cloudflare Workers Node.js and Web Crypto support](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)
- [Drizzle migrations](https://orm.drizzle.team/docs/migrations)
- [`jose` runtime compatibility](https://www.npmjs.com/package/jose)
