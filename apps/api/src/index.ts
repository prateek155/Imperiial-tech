import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ApiSuccess } from "@imperiial/types";
import type { ApiEnv } from "./env";
import { isHttpsRequest, isRequestOriginAllowed, matchAllowedOrigin } from "./lib/http";
import { adminAuthRoutes } from "./routes/admin-auth";
import { cityAdminRoutes } from "./routes/city-admin";
import { cmsRoutes, publicCmsRoutes } from "./routes/cms";
import { emailAdminRoutes, webhookRoutes } from "./routes/email-admin";
import { ownerPortalRoutes } from "./routes/owner-portal";
import { leadsAdminRoutes } from "./routes/leads";
import { programsAdminRoutes, programsApplyRoutes, programsPublicRoutes } from "./routes/programs";
import { startupDiscoveryRoutes } from "./routes/startups";
import { startupsAdminRoutes } from "./routes/startups-admin";
import { systemAdminRoutes } from "./routes/system-admin";

const app = new Hono<ApiEnv>();

app.use("*", async (context, next) => {
  context.header("X-Content-Type-Options", "nosniff");
  context.header("X-Frame-Options", "DENY");
  context.header("Referrer-Policy", "strict-origin-when-cross-origin");
  context.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  context.header(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  if (isHttpsRequest(context)) {
    context.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  await next();
});

app.use("/api/v1/admin/*", cors({
  origin: (origin, context) => matchAllowedOrigin(origin, context.env?.ADMIN_WEB_ORIGIN, "http://localhost:3000"),
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "X-Admin-Request"],
  credentials: true,
  maxAge: 600,
}));

app.use("/api/v1/contact", cors({
  origin: (origin, context) => matchAllowedOrigin(
    origin,
    context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN,
    "http://localhost:3000",
  ),
  allowMethods: ["POST", "OPTIONS"],
  allowHeaders: ["Content-Type", "X-Contact-Form"],
  maxAge: 600,
}));

app.use("/api/v1/programs/*", cors({
  origin: (origin, context) => matchAllowedOrigin(
    origin,
    context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN,
    "http://localhost:3000",
  ),
  allowMethods: ["POST", "OPTIONS"],
  allowHeaders: ["Content-Type", "X-Program-Form"],
  maxAge: 600,
}));

app.use("/api/v1/public/*", cors({
  origin: (origin, context) => matchAllowedOrigin(
    origin,
    context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN,
    "http://localhost:3000",
  ),
  allowMethods: ["GET", "OPTIONS"],
  allowHeaders: ["Content-Type"],
  maxAge: 600,
}));

app.use("/api/v1/owner/*", cors({
  origin: (origin, context) => matchAllowedOrigin(
    origin,
    context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN,
    "http://localhost:3000",
  ),
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "X-Owner-Request"],
  credentials: true,
  maxAge: 600,
}));

app.use("/api/v1/owner/*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  if (["POST", "PUT", "PATCH", "DELETE"].includes(context.req.method.toUpperCase())) {
    const allowedOrigins = context.env?.PUBLIC_WEB_ORIGIN || context.env?.ADMIN_WEB_ORIGIN;
    if (
      !isRequestOriginAllowed(context, allowedOrigins, "http://localhost:3000") ||
      context.req.header("x-owner-request") !== "1" ||
      !context.req.header("content-type")?.toLowerCase().startsWith("application/json")
    ) {
      return context.json({
        success: false as const,
        error: { code: "REQUEST_REJECTED", message: "This owner request could not be verified." },
      }, 403);
    }
  }
  await next();
});

app.use("/api/v1/public/*", async (context, next) => {
  context.header("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
  await next();
});

app.use("/api/v1/admin/*", async (context, next) => {
  context.header("Cache-Control", "no-store");
  if (["POST", "PUT", "PATCH", "DELETE"].includes(context.req.method.toUpperCase())) {
    if (
      !isRequestOriginAllowed(context, context.env?.ADMIN_WEB_ORIGIN, "http://localhost:3000") ||
      context.req.header("x-admin-request") !== "1" ||
      !context.req.header("content-type")?.toLowerCase().startsWith("application/json")
    ) {
      return context.json({
        success: false as const,
        error: { code: "REQUEST_REJECTED", message: "This admin request could not be verified." },
      }, 403);
    }
  }
  await next();
});

app.get("/api/v1/health", (context) => {
  const response = {
    success: true,
    message: "Imperiial API is running",
  } satisfies ApiSuccess;

  return context.json(response);
});

app.route("/api/v1/admin/auth", adminAuthRoutes);
app.route("/api/v1/admin/cms", cmsRoutes);
app.route("/api/v1/admin/city", cityAdminRoutes);
app.route("/api/v1/admin/startups", startupsAdminRoutes);
app.route("/api/v1/admin/system", systemAdminRoutes);
app.route("/api/v1/admin/email", emailAdminRoutes);
app.route("/api/v1/admin/leads", leadsAdminRoutes);
app.route("/api/v1/admin/programs", programsAdminRoutes);
app.route("/api/v1/webhooks", webhookRoutes);
app.route("/api/v1/owner", ownerPortalRoutes);
app.route("/api/v1/programs", programsApplyRoutes);
app.route("/api/v1/public/programs", programsPublicRoutes);
app.route("/api/v1", publicCmsRoutes);
app.route("/api/v1/public/startups", startupDiscoveryRoutes);

export default app;
