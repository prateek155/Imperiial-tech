# Startup Hub Discovery and City (Phases 5–6)

## Routes

- `/startup-hub` — landing page, district cards, featured-profile empty state and contact CTA.
- `/startup-hub/explore` — interactive 3D city, 2D district map, search, directory filters and profile preview.
- `/startup-hub/district/:slug` — district information and pre-filtered directory.
- `/startup-hub/startups` — searchable and filterable public directory.
- `/startup/:slug` — public profile route for approved startup profiles.

## Current startup data

The Phase 1–4 database has no startup or district tables. Phases 5–6 add no database migration and do not repurpose service, product, blog or portfolio content as startups. There are no published startup records and no Phase 5 demonstration records to reuse. District counts are zero, and the interface explains that public profiles will appear once they are approved and published.

The shared catalog in `packages/types/src/startups.ts` defines Technology, Finance, Commerce, Health, Education and Innovation districts. Public startup interfaces intentionally contain only company display fields; owner, contact and application data are excluded. A public startup may carry an optional `cityBuilding` placement. The current API data provider returns no placements until a trusted startup publishing workflow supplies them.

## Read-only API

The Hono Worker exposes public endpoints under `/api/v1/public/startups`:

- `GET /` — accepts `q`, `industry`, `district`, `verification`, `sort`, `page` and `pageSize`; validates them with Zod and returns a typed directory response.
- `GET /districts` — returns district definitions with counts derived from published public records.
- `GET /:slug` — returns a public profile or `404 STARTUP_NOT_FOUND`.

Only approved, published records should be connected to this read-only provider in a future data phase. The current provider is deliberately empty. These endpoints are public read operations; they do not mutate data or expose owner details.

## Phase 6 3D architecture

`StartupDirectoryBrowser` owns the current search, filters, paging, selected startup, selected district and 3D/map/list view state. It dynamically imports `StartupCity3D` with server-side rendering disabled, so the server-rendered page does not evaluate browser-only Three.js modules. All three views keep using the existing public directory response and profile routes.

City layout data is separate from rendering code in `apps/web/src/data/startup-city.ts`. It defines the six district plots, their coordinates and accents, generic city infrastructure, and `createStartupCitySceneData()`, which adds a real company building only when its public startup record has an explicit `cityBuilding` placement. The WebGL renderer consumes those typed city/building records; Phase 8 can replace the empty API source with persisted placements without encoding company data in the scene components.

Reusable building templates live in `apps/web/src/components/startup-city-building.tsx`: startup office, corporate mid-rise, glass skyscraper, premium headquarters and innovation campus. Generated windows use instanced meshes. If a startup has a public logo URL, the nameboard attempts a CORS-safe canvas load and retains a text monogram if the image cannot be used. Selecting a startup with no placement opens its real profile preview and district focus without inventing a city building.

`StartupCityEnvironment` composes roads, sidewalks, district plots, park trees, streetlights, district signs and the central landmark. The reusable landmark is a generated GLB at `apps/web/public/models/imperiial-city-landmark.glb` (7,764 bytes); its reproducible generator is `apps/web/scripts/generate-city-landmark.mjs`. It has no external texture files. The model is lazy-loaded with the 3D scene.

`StartupCity3D` provides an initial isometric overview, orbit, zoom, pan and touch controls, animated camera focus, selected-building emphasis, hover labels, reset and a district selection target. Performance mode is enabled for narrow screens, reduced-motion preferences and devices reporting less than 4 GB of memory. It caps pixel ratio, disables shadows and antialiasing in that mode; repeated windows, trees and streetlights use instanced meshes. Loading status includes progress. A renderer error or unavailable WebGL offers the existing lightweight 2D map and list views.

## Deployment compatibility

The Next.js route loads the renderer on the client only, while the GLB is a static file under `public/` and is served through the existing OpenNext Cloudflare asset binding. No database or Worker runtime changes are required for the city rendering phase. R3F v9 is paired with React 19; the exact Three.js, R3F, Drei and matching TypeScript definition versions are pinned in the web workspace manifest and lockfile.

## Verification and limits

The API query schema, search/filter/sort/pagination behavior, mounted public route and honest empty-catalog response are covered in `apps/api/tests/startups.test.ts`. Phase 6 validation passed ESLint, TypeScript, all 10 API tests, the API Worker dry-run and the OpenNext Cloudflare production bundle. OpenNext's Next.js compile and route prerendering completed. The current workspace has no approved startup data, so allocated startup nameboards, company-specific building selection and profile details cannot be exercised with live companies. A browser smoke check could not reach the local development server from the isolated browser session. No startup registrations, admin city editor or database-backed placements are part of Phase 6.

OpenNext production builds in this OneDrive Windows workspace have previously stopped with `EPERM` while creating generated `.next/types` route directories. Run the Cloudflare production build from WSL or Linux CI if this filesystem error recurs. Browser/WebGL availability also depends on the user's device; the 2D map and list remain available as fallbacks.
