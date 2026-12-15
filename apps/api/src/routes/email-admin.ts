import { Hono } from "hono";
import { z } from "zod";
import type { Database } from "@imperiial/database";
import type { ApiEnv, Bindings } from "../env";
import { auditAdminRequest, getDatabase, recordAdminAudit, requireAdmin, requirePermission } from "../lib/admin-access";
import { EMAIL_EVENT_CATALOG, EMAIL_TEMPLATE_KEYS, type EmailTemplateKey } from "../lib/email/email-events";
import {
  getEmailLogs,
  getEmailOverview,
  getEmailSettings,
  handleResendWebhook,
  listMergedEmailTemplates,
  previewEmailTemplate,
  resetEmailTemplateOverride,
  retryEmailLog,
  sendTemplatedEmail,
  testResendConnection,
  updateEmailSettings,
  updateEmailTemplateOverride,
} from "../lib/email/email-service";
import { validateEmailAddress } from "../lib/email/email-validation";
import type { EmailProviderAdapter } from "../lib/email/resend-provider";
import { jsonError, parseJsonBody, uuidSchema } from "../lib/http";

export type EmailAdminDeps = {
  getDb?: ((bindings: Bindings) => Database) | undefined;
  provider?: EmailProviderAdapter | undefined;
};

const templateKeySchema = z.enum(EMAIL_TEMPLATE_KEYS);

const updateSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  fromName: z.string().trim().min(1).max(120).optional(),
  fromAddress: z.string().trim().email().max(254).optional(),
  replyTo: z.string().trim().email().max(254).optional(),
  adminRecipients: z.array(z.string().trim().email().max(254)).max(15).optional(),
  preferences: z.record(z.string(), z.boolean()).optional(),
}).strict();

const updateTemplateSchema = z.object({
  enabled: z.boolean().optional(),
  subject: z.string().trim().min(3).max(220).optional(),
  preheader: z.string().trim().max(260).optional(),
  heading: z.string().trim().min(2).max(180).optional(),
  bodyText: z.string().trim().min(5).max(6000).optional(),
  ctaLabel: z.string().trim().min(2).max(80).optional(),
}).strict();

const previewTemplateSchema = z.object({
  variables: z.record(z.string(), z.string()).default({}),
}).strict();

const testSendSchema = z.object({
  templateKey: templateKeySchema,
  to: z.string().trim().email().max(254),
  variables: z.record(z.string(), z.string()).default({}),
}).strict();

const retrySchema = z.object({
  targetEmail: z.string().trim().email().max(254),
}).strict();

export function createEmailAdminRoutes(deps: EmailAdminDeps = {}) {
  const routes = new Hono<ApiEnv>();
  const resolveDb = deps.getDb ?? getDatabase;

  routes.get("/overview", requireAdmin, auditAdminRequest, requirePermission("settings.read"), async (context) => {
    try {
      const database = resolveDb(context.env);
      const data = await getEmailOverview(database, context.env ?? {});
      return context.json({ success: true as const, data });
    } catch {
      return jsonError(context, "EMAIL_OVERVIEW_UNAVAILABLE", "Email overview could not be loaded.", 503);
    }
  });

  routes.get("/settings", requireAdmin, auditAdminRequest, requirePermission("settings.read"), async (context) => {
    try {
      const data = await getEmailSettings(resolveDb(context.env), context.env ?? {});
      return context.json({ success: true as const, data });
    } catch {
      return jsonError(context, "EMAIL_SETTINGS_UNAVAILABLE", "Email settings could not be loaded.", 503);
    }
  });

  routes.patch("/settings", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
    const parsed = await parseJsonBody(context, updateSettingsSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const database = resolveDb(context.env);
      const admin = context.get("admin");
      const prefs: Partial<Record<EmailTemplateKey, boolean>> | undefined = parsed.data.preferences
        ? Object.fromEntries(
            Object.entries(parsed.data.preferences).filter(([key]) =>
              (EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key),
            ),
          )
        : undefined;

      const updated = await updateEmailSettings(
        database,
        context.env ?? {},
        {
          enabled: parsed.data.enabled,
          fromName: parsed.data.fromName,
          fromAddress: parsed.data.fromAddress,
          replyTo: parsed.data.replyTo,
          adminRecipients: parsed.data.adminRecipients,
          preferences: prefs,
        },
        admin.id,
      );

      await recordAdminAudit(database, {
        adminUserId: admin.id,
        event: "email.settings.updated",
        resource: "website_setting",
        resourceId: "email_config",
        metadata: {
          enabled: updated.enabled,
          adminRecipientCount: updated.adminRecipients.length,
        },
      });
      return context.json({ success: true as const, data: updated });
    } catch (reason) {
      return jsonError(context, "SETTINGS_UPDATE_FAILED", reason instanceof Error ? reason.message : "Email settings could not be saved.", 400);
    }
  });

  routes.post("/settings/test-connection", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
    const status = await testResendConnection(context.env ?? {}, { provider: deps.provider });
    return context.json({ success: status.ok, data: status }, status.ok ? 200 : 503);
  });

  routes.get("/templates", requireAdmin, auditAdminRequest, requirePermission("settings.read"), async (context) => {
    try {
      const data = await listMergedEmailTemplates(resolveDb(context.env));
      return context.json({ success: true as const, data });
    } catch {
      return jsonError(context, "TEMPLATES_UNAVAILABLE", "Email templates could not be loaded.", 503);
    }
  });

  routes.patch("/templates/:key", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
    const key = templateKeySchema.safeParse(context.req.param("key"));
    if (!key.success) return jsonError(context, "INVALID_TEMPLATE", "Unknown email template key.", 404);
    const parsed = await parseJsonBody(context, updateTemplateSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const database = resolveDb(context.env);
      const admin = context.get("admin");
      const updated = await updateEmailTemplateOverride(database, key.data, parsed.data, admin.id);
      await recordAdminAudit(database, {
        adminUserId: admin.id,
        event: "email.template.updated",
        resource: "website_setting",
        resourceId: key.data,
        metadata: { enabled: updated.enabled },
      });
      return context.json({ success: true as const, data: updated });
    } catch {
      return jsonError(context, "TEMPLATE_UPDATE_FAILED", "Email template could not be updated.", 400);
    }
  });

  routes.post("/templates/:key/reset", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
    const key = templateKeySchema.safeParse(context.req.param("key"));
    if (!key.success) return jsonError(context, "INVALID_TEMPLATE", "Unknown email template key.", 404);
    try {
      const database = resolveDb(context.env);
      const admin = context.get("admin");
      const restored = await resetEmailTemplateOverride(database, key.data, admin.id);
      await recordAdminAudit(database, {
        adminUserId: admin.id,
        event: "email.template.reset",
        resource: "website_setting",
        resourceId: key.data,
      });
      return context.json({ success: true as const, data: restored });
    } catch {
      return jsonError(context, "TEMPLATE_RESET_FAILED", "Email template could not be reset.", 400);
    }
  });

  routes.post("/templates/:key/preview", requireAdmin, auditAdminRequest, requirePermission("settings.read"), async (context) => {
    const key = templateKeySchema.safeParse(context.req.param("key"));
    if (!key.success) return jsonError(context, "INVALID_TEMPLATE", "Unknown email template key.", 404);
    const parsed = await parseJsonBody(context, previewTemplateSchema);
    if ("response" in parsed) return parsed.response;

    try {
      const rendered = await previewEmailTemplate(resolveDb(context.env), context.env ?? {}, key.data, parsed.data.variables);
      return context.json({ success: true as const, data: rendered });
    } catch {
      return jsonError(context, "PREVIEW_FAILED", "Email template preview failed.", 400);
    }
  });

  routes.get("/logs", requireAdmin, auditAdminRequest, requirePermission("settings.read"), async (context) => {
    try {
      const status = context.req.query("status");
      const templateKey = context.req.query("templateKey");
      const logs = await getEmailLogs(resolveDb(context.env), { status, templateKey, limit: 150 });
      return context.json({ success: true as const, data: logs });
    } catch {
      return jsonError(context, "LOGS_UNAVAILABLE", "Email delivery logs could not be loaded.", 503);
    }
  });

  routes.post("/logs/:id/retry", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
    const id = uuidSchema.safeParse(context.req.param("id"));
    if (!id.success) return jsonError(context, "INVALID_ID", "Invalid email log ID.");
    const parsed = await parseJsonBody(context, retrySchema);
    if ("response" in parsed) return parsed.response;

    try {
      const result = await retryEmailLog(
        resolveDb(context.env),
        context.env ?? {},
        id.data,
        parsed.data.targetEmail,
        context.get("admin").id,
        { provider: deps.provider },
      );
      if (!result.ok) {
        return jsonError(context, "RETRY_FAILED", result.error || "Retry could not be completed.", 400);
      }
      return context.json({ success: true as const, data: result });
    } catch {
      return jsonError(context, "RETRY_FAILED", "Email retry failed.", 503);
    }
  });

  routes.post("/test-send", requireAdmin, auditAdminRequest, requirePermission("settings.manage"), async (context) => {
    const parsed = await parseJsonBody(context, testSendSchema);
    if ("response" in parsed) return parsed.response;
    const cleanEmail = validateEmailAddress(parsed.data.to);
    if (!cleanEmail) return jsonError(context, "INVALID_RECIPIENT", "Enter a valid recipient email address.");

    try {
      const eventDef = EMAIL_EVENT_CATALOG[parsed.data.templateKey];
      const result = await sendTemplatedEmail(
        resolveDb(context.env),
        context.env ?? {},
        {
          to: cleanEmail,
          templateKey: parsed.data.templateKey,
          variables: { ...eventDef.sampleVars, ...parsed.data.variables },
          adminUserId: context.get("admin").id,
          idempotencyKey: `admin-test:${parsed.data.templateKey}:${Date.now()}`,
        },
        { provider: deps.provider },
      );
      if (!result.ok) {
        return jsonError(context, result.status === "SKIPPED" ? "EMAIL_DISABLED" : "SEND_FAILED", result.error || "Test email was not sent.", result.status === "SKIPPED" ? 503 : 400);
      }
      return context.json({ success: true as const, data: result, message: "Test email dispatched via Resend." });
    } catch {
      return jsonError(context, "TEST_SEND_FAILED", "Test email failed.", 503);
    }
  });

  return routes;
}

export const emailAdminRoutes = createEmailAdminRoutes();

export function createWebhookRoutes(deps: { getDb?: ((bindings: Bindings) => Database) | undefined } = {}) {
  const routes = new Hono<ApiEnv>();
  const resolveDb = deps.getDb ?? getDatabase;

  routes.post("/resend", async (context) => {
    if (!context.env?.DATABASE_URL && !deps.getDb) {
      return jsonError(context, "WEBHOOK_UNAVAILABLE", "Database is not configured.", 503);
    }
    const rawBody = await context.req.text();
    const outcome = await handleResendWebhook(resolveDb(context.env), context.env ?? {}, {
      rawBody,
      svixId: context.req.header("svix-id"),
      svixTimestamp: context.req.header("svix-timestamp"),
      svixSignature: context.req.header("svix-signature"),
    });
    return context.json(outcome.body, outcome.statusCode as 200 | 400 | 401 | 503);
  });

  return routes;
}

export const webhookRoutes = createWebhookRoutes();
