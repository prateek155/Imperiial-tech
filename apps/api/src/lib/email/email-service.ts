import { and, desc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { adminAuditLogs, websiteSettings, type Database } from "@imperiial/database";
import type { ApiEnv, Bindings } from "../../env";
import {
  EMAIL_EVENT_CATALOG,
  EMAIL_TEMPLATE_KEYS,
  type EmailTemplateKey,
} from "./email-events";
import { renderEmailTemplate } from "./email-renderer";
import {
  applyTemplateOverride,
  DEFAULT_EMAIL_TEMPLATES,
  type EmailTemplateOverride,
} from "./email-templates";
import {
  hashEmailForLog,
  maskEmailAddress,
  parseRecipientList,
  stripHeaderNewlines,
  validateEmailAddress,
  validateTemplateVariables,
} from "./email-validation";
import {
  ResendEmailProvider,
  verifyResendWebhookSignature,
  type EmailProviderAdapter,
} from "./resend-provider";

const EMAIL_CONFIG_KEY = "email_config";
const EMAIL_TEMPLATES_KEY = "email_templates";
const EMAIL_SUPPRESSIONS_KEY = "email_suppressions";

export type DeliveryStatus =
  | "SENT"
  | "DELIVERED"
  | "DELAYED"
  | "BOUNCED"
  | "COMPLAINED"
  | "FAILED"
  | "SKIPPED";

export type EmailSettings = {
  enabled: boolean;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  adminRecipients: string[];
  preferences: Partial<Record<EmailTemplateKey, boolean>>;
  providerConfigured: boolean;
  webhookConfigured: boolean;
};

export type EmailLogEntry = {
  id: string;
  event: string;
  templateKey: string;
  eventName: string;
  recipientMasked: string;
  subject: string;
  deliveryStatus: DeliveryStatus;
  providerMessageId: string | null;
  errorSummary: string | null;
  retryCount: number;
  createdAt: string;
};

export type EmailServiceDeps = {
  provider?: EmailProviderAdapter | undefined;
  fetchFn?: typeof fetch | undefined;
};

export type SendTemplatedEmailInput = {
  to: string | string[];
  templateKey: EmailTemplateKey;
  variables: Record<string, string | number | boolean | null | undefined>;
  replyTo?: string | undefined;
  idempotencyKey?: string | undefined;
  adminUserId?: string | null | undefined;
  requestId?: string | undefined;
  allowBypassEnabledCheck?: boolean | undefined;
};

export type SendEmailResult = {
  ok: boolean;
  status: DeliveryStatus;
  providerMessageId: string | null;
  logId: string | null;
  error?: string | undefined;
  duplicate?: boolean | undefined;
};

async function readSettingValue(database: Database, key: string): Promise<Record<string, unknown>> {
  const [row] = await database
    .select({ publishedValue: websiteSettings.publishedValue })
    .from(websiteSettings)
    .where(eq(websiteSettings.key, key))
    .limit(1);
  return row?.publishedValue && typeof row.publishedValue === "object" ? row.publishedValue : {};
}

async function upsertSettingValue(
  database: Database,
  key: string,
  value: Record<string, unknown>,
  adminUserId: string | null = null,
): Promise<void> {
  const [existing] = await database
    .select({ key: websiteSettings.key })
    .from(websiteSettings)
    .where(eq(websiteSettings.key, key))
    .limit(1);

  if (existing) {
    await database
      .update(websiteSettings)
      .set({
        draftValue: value,
        publishedValue: value,
        updatedBy: adminUserId,
        updatedAt: new Date(),
      })
      .where(eq(websiteSettings.key, key));
  } else {
    await database.insert(websiteSettings).values({
      key,
      draftValue: value,
      publishedValue: value,
      updatedBy: adminUserId,
    });
  }
}

export async function getEmailSettings(database: Database, bindings: Bindings): Promise<EmailSettings> {
  const stored = await readSettingValue(database, EMAIL_CONFIG_KEY);
  const envEnabled = bindings.EMAIL_ENABLED === "true";
  const dbEnabled = typeof stored.enabled === "boolean" ? stored.enabled : envEnabled;

  const fromName = stripHeaderNewlines(
    typeof stored.fromName === "string" && stored.fromName.trim()
      ? stored.fromName
      : bindings.EMAIL_FROM_NAME?.trim() || "Imperiial.tech",
  );
  const fromAddress =
    validateEmailAddress(stored.fromAddress) ??
    validateEmailAddress(bindings.EMAIL_FROM_ADDRESS) ??
    "noreply@imperiialco.tech";
  const replyTo =
    validateEmailAddress(stored.replyTo) ??
    validateEmailAddress(bindings.EMAIL_REPLY_TO) ??
    "support@imperiialco.tech";

  const storedAdmins = parseRecipientList(stored.adminRecipients);
  const envAdmins = parseRecipientList(bindings.ADMIN_NOTIFICATION_EMAIL);
  const adminRecipients = storedAdmins.length ? storedAdmins : envAdmins;

  const rawPrefs = stored.preferences && typeof stored.preferences === "object"
    ? (stored.preferences as Record<string, unknown>)
    : {};
  const preferences: Partial<Record<EmailTemplateKey, boolean>> = {};
  for (const key of EMAIL_TEMPLATE_KEYS) {
    if (typeof rawPrefs[key] === "boolean") {
      preferences[key] = rawPrefs[key] as boolean;
    }
  }

  return {
    enabled: Boolean(dbEnabled && (bindings.RESEND_API_KEY || stored.enabled === true)),
    fromName,
    fromAddress,
    replyTo,
    adminRecipients,
    preferences,
    providerConfigured: Boolean(bindings.RESEND_API_KEY?.trim()),
    webhookConfigured: Boolean(bindings.RESEND_WEBHOOK_SECRET?.trim()),
  };
}

export async function updateEmailSettings(
  database: Database,
  bindings: Bindings,
  patch: {
    enabled?: boolean | undefined;
    fromName?: string | undefined;
    fromAddress?: string | undefined;
    replyTo?: string | undefined;
    adminRecipients?: string[] | undefined;
    preferences?: Partial<Record<EmailTemplateKey, boolean>> | undefined;
  },
  adminUserId: string,
): Promise<EmailSettings> {
  const current = await getEmailSettings(database, bindings);
  const nextFromAddress = patch.fromAddress ? validateEmailAddress(patch.fromAddress) : current.fromAddress;
  if (!nextFromAddress) throw new Error("Invalid sender email address.");
  const nextReplyTo = patch.replyTo ? validateEmailAddress(patch.replyTo) : current.replyTo;
  if (!nextReplyTo) throw new Error("Invalid reply-to email address.");

  const nextValue: Record<string, unknown> = {
    enabled: patch.enabled ?? current.enabled,
    fromName: patch.fromName ? stripHeaderNewlines(patch.fromName).slice(0, 120) : current.fromName,
    fromAddress: nextFromAddress,
    replyTo: nextReplyTo,
    adminRecipients: patch.adminRecipients ? parseRecipientList(patch.adminRecipients) : current.adminRecipients,
    preferences: patch.preferences ? { ...current.preferences, ...patch.preferences } : current.preferences,
  };

  await upsertSettingValue(database, EMAIL_CONFIG_KEY, nextValue, adminUserId);
  return getEmailSettings(database, bindings);
}

export async function getTemplateOverrides(database: Database): Promise<Record<string, EmailTemplateOverride>> {
  const raw = await readSettingValue(database, EMAIL_TEMPLATES_KEY);
  const overrides: Record<string, EmailTemplateOverride> = {};
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const entry = raw[key];
    if (entry && typeof entry === "object") {
      overrides[key] = entry as EmailTemplateOverride;
    }
  }
  return overrides;
}

export async function listMergedEmailTemplates(database: Database) {
  const overrides = await getTemplateOverrides(database);
  return EMAIL_TEMPLATE_KEYS.map((key) => {
    const eventDef = EMAIL_EVENT_CATALOG[key];
    const override = overrides[key];
    const merged = applyTemplateOverride(DEFAULT_EMAIL_TEMPLATES[key], override);
    return {
      key,
      eventName: eventDef.eventName,
      label: eventDef.label,
      audience: eventDef.audience,
      description: eventDef.description,
      requiredVars: eventDef.requiredVars,
      sampleVars: eventDef.sampleVars,
      enabled: merged.enabled,
      subject: merged.subject,
      preheader: merged.preheader,
      heading: merged.heading,
      bodyText: merged.bodyParagraphs.join("\n\n"),
      ctaLabel: merged.ctaLabel,
      hasOverride: Boolean(override),
    };
  });
}

export async function updateEmailTemplateOverride(
  database: Database,
  key: EmailTemplateKey,
  override: EmailTemplateOverride,
  adminUserId: string,
) {
  const overrides = await getTemplateOverrides(database);
  overrides[key] = {
    ...(overrides[key] ?? {}),
    ...override,
    updatedAt: new Date().toISOString(),
  };
  await upsertSettingValue(database, EMAIL_TEMPLATES_KEY, overrides, adminUserId);
  return applyTemplateOverride(DEFAULT_EMAIL_TEMPLATES[key], overrides[key]);
}

export async function resetEmailTemplateOverride(
  database: Database,
  key: EmailTemplateKey,
  adminUserId: string,
) {
  const overrides = await getTemplateOverrides(database);
  delete overrides[key];
  await upsertSettingValue(database, EMAIL_TEMPLATES_KEY, overrides, adminUserId);
  return DEFAULT_EMAIL_TEMPLATES[key];
}

export async function previewEmailTemplate(
  database: Database,
  bindings: Bindings,
  key: EmailTemplateKey,
  variables?: Record<string, string | number | boolean | null | undefined>,
) {
  const overrides = await getTemplateOverrides(database);
  const template = applyTemplateOverride(DEFAULT_EMAIL_TEMPLATES[key], overrides[key]);
  const eventDef = EMAIL_EVENT_CATALOG[key];
  const mergedVars = {
    ...eventDef.sampleVars,
    ...(variables ?? {}),
  };
  const checked = validateTemplateVariables(eventDef.requiredVars, mergedVars);
  const siteOrigin = bindings.PUBLIC_WEB_ORIGIN || bindings.ADMIN_WEB_ORIGIN || "https://imperiial.tech";
  const rendered = renderEmailTemplate(template, checked.sanitized, siteOrigin);
  return {
    valid: checked.valid,
    missingVariables: checked.missing,
    templateEnabled: template.enabled,
    ...rendered,
  };
}

function resolveProvider(bindings: Bindings, deps: EmailServiceDeps = {}): EmailProviderAdapter | null {
  if (deps.provider) return deps.provider;
  const apiKey = bindings.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return new ResendEmailProvider(apiKey, deps.fetchFn ?? fetch);
}

async function isEmailSuppressed(database: Database, recipientHash: string): Promise<string | null> {
  const raw = await readSettingValue(database, EMAIL_SUPPRESSIONS_KEY);
  const hashes = raw.hashes && typeof raw.hashes === "object"
    ? (raw.hashes as Record<string, { reason?: string }>)
    : {};
  return hashes[recipientHash]?.reason ?? null;
}

async function addEmailSuppression(
  database: Database,
  recipientHash: string,
  reason: "BOUNCED" | "COMPLAINED",
): Promise<void> {
  const raw = await readSettingValue(database, EMAIL_SUPPRESSIONS_KEY);
  const hashes = raw.hashes && typeof raw.hashes === "object"
    ? { ...(raw.hashes as Record<string, unknown>) }
    : {};
  hashes[recipientHash] = { reason, updatedAt: new Date().toISOString() };
  await upsertSettingValue(database, EMAIL_SUPPRESSIONS_KEY, { hashes }, null);
}

async function hasDuplicateIdempotencyKey(database: Database, idempotencyKey: string): Promise<boolean> {
  const recent = await database
    .select({ metadata: adminAuditLogs.metadata })
    .from(adminAuditLogs)
    .where(eq(adminAuditLogs.resource, "email"))
    .orderBy(desc(adminAuditLogs.createdAt))
    .limit(100);
  return recent.some(
    (row) => row.metadata && row.metadata.idempotencyKey === idempotencyKey && row.metadata.deliveryStatus !== "FAILED",
  );
}

async function recordEmailLog(
  database: Database,
  entry: {
    adminUserId: string | null;
    templateKey: string;
    eventName: string;
    recipientMasked: string;
    recipientHash: string;
    subject: string;
    deliveryStatus: DeliveryStatus;
    providerMessageId: string | null;
    idempotencyKey?: string | undefined;
    errorSummary?: string | undefined;
    retryCount: number;
    variablesJson?: string | undefined;
    requestId?: string | undefined;
  },
): Promise<string | null> {
  try {
    const [inserted] = await database.insert(adminAuditLogs).values({
      adminUserId: entry.adminUserId,
      event: `email.${entry.templateKey}`.slice(0, 120),
      resource: "email",
      resourceId: (entry.providerMessageId || entry.idempotencyKey || crypto.randomUUID()).slice(0, 160),
      outcome: entry.deliveryStatus,
      requestId: entry.requestId?.slice(0, 128),
      metadata: {
        templateKey: entry.templateKey,
        eventName: entry.eventName,
        recipientMasked: entry.recipientMasked,
        recipientHash: entry.recipientHash,
        subject: entry.subject.slice(0, 200),
        deliveryStatus: entry.deliveryStatus,
        providerMessageId: entry.providerMessageId,
        idempotencyKey: entry.idempotencyKey ?? null,
        errorSummary: entry.errorSummary ? entry.errorSummary.slice(0, 240) : null,
        retryCount: entry.retryCount,
        variablesJson: entry.variablesJson ?? null,
      },
    }).returning({ id: adminAuditLogs.id });
    return inserted?.id ?? null;
  } catch (reason) {
    console.error("Failed to store email delivery log", reason instanceof Error ? reason.message : "unknown");
    return null;
  }
}

export async function sendTemplatedEmail(
  database: Database,
  bindings: Bindings,
  input: SendTemplatedEmailInput,
  deps: EmailServiceDeps = {},
): Promise<SendEmailResult> {
  const recipients = parseRecipientList(input.to);
  if (!recipients.length) {
    return { ok: false, status: "FAILED", providerMessageId: null, logId: null, error: "Invalid recipient email address." };
  }

  const eventDef = EMAIL_EVENT_CATALOG[input.templateKey];
  const settings = await getEmailSettings(database, bindings);
  const overrides = await getTemplateOverrides(database);
  const template = applyTemplateOverride(DEFAULT_EMAIL_TEMPLATES[input.templateKey], overrides[input.templateKey]);
  const siteOrigin = bindings.PUBLIC_WEB_ORIGIN || bindings.ADMIN_WEB_ORIGIN || "https://imperiial.tech";

  const checked = validateTemplateVariables(eventDef.requiredVars, {
    supportEmail: settings.replyTo,
    ...input.variables,
  });
  if (!checked.valid) {
    const msg = `Missing required template variables: ${checked.missing.join(", ")}`;
    return { ok: false, status: "FAILED", providerMessageId: null, logId: null, error: msg };
  }

  const rendered = renderEmailTemplate(template, checked.sanitized, siteOrigin);
  const prefEnabled = settings.preferences[input.templateKey] ?? true;

  let lastResult: SendEmailResult = {
    ok: false,
    status: "SKIPPED",
    providerMessageId: null,
    logId: null,
  };

  for (const recipient of recipients) {
    const recipientHash = await hashEmailForLog(recipient);
    const recipientMasked = maskEmailAddress(recipient);
    const scopedIdempotency = input.idempotencyKey ? `${input.idempotencyKey}:${recipientHash}` : undefined;

    if (scopedIdempotency && (await hasDuplicateIdempotencyKey(database, scopedIdempotency))) {
      lastResult = { ok: true, status: "SKIPPED", providerMessageId: null, logId: null, duplicate: true };
      continue;
    }

    const provider = resolveProvider(bindings, deps);
    const serviceEnabled = input.allowBypassEnabledCheck
      ? Boolean(provider)
      : Boolean(settings.enabled && template.enabled && prefEnabled && provider);

    if (!provider || !serviceEnabled) {
      const reason = !provider
        ? "Resend provider is not configured (RESEND_API_KEY missing)."
        : !template.enabled || !prefEnabled
          ? "Template or event preference is disabled."
          : "Email service is disabled (EMAIL_ENABLED=false).";
      const logId = await recordEmailLog(database, {
        adminUserId: input.adminUserId ?? null,
        templateKey: input.templateKey,
        eventName: eventDef.eventName,
        recipientMasked,
        recipientHash,
        subject: rendered.subject,
        deliveryStatus: "SKIPPED",
        providerMessageId: null,
        idempotencyKey: scopedIdempotency,
        errorSummary: reason,
        retryCount: 0,
        requestId: input.requestId,
      });
      lastResult = { ok: false, status: "SKIPPED", providerMessageId: null, logId, error: reason };
      continue;
    }

    const suppression = await isEmailSuppressed(database, recipientHash);
    if (suppression) {
      const reason = `Skipped suppressed recipient (${suppression}).`;
      const logId = await recordEmailLog(database, {
        adminUserId: input.adminUserId ?? null,
        templateKey: input.templateKey,
        eventName: eventDef.eventName,
        recipientMasked,
        recipientHash,
        subject: rendered.subject,
        deliveryStatus: "SKIPPED",
        providerMessageId: null,
        idempotencyKey: scopedIdempotency,
        errorSummary: reason,
        retryCount: 0,
        requestId: input.requestId,
      });
      lastResult = { ok: false, status: "SKIPPED", providerMessageId: null, logId, error: reason };
      continue;
    }

    const resolvedReplyTo = (input.replyTo ? validateEmailAddress(input.replyTo) : null) ?? settings.replyTo;
    const outcome = await provider.send({
      from: `${settings.fromName} <${settings.fromAddress}>`,
      to: [recipient],
      replyTo: resolvedReplyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: scopedIdempotency,
      tags: [
        { name: "template", value: input.templateKey },
        { name: "event", value: eventDef.eventName.replace(/[^a-zA-Z0-9_-]/g, "_") },
      ],
    });

    const deliveryStatus: DeliveryStatus = outcome.ok ? "SENT" : "FAILED";
    const logId = await recordEmailLog(database, {
      adminUserId: input.adminUserId ?? null,
      templateKey: input.templateKey,
      eventName: eventDef.eventName,
      recipientMasked,
      recipientHash,
      subject: rendered.subject,
      deliveryStatus,
      providerMessageId: outcome.providerMessageId,
      idempotencyKey: scopedIdempotency,
      errorSummary: outcome.errorMessage,
      retryCount: Math.max(0, outcome.attempts - 1),
      variablesJson: outcome.ok ? undefined : JSON.stringify(checked.sanitized),
      requestId: input.requestId,
    });

    lastResult = {
      ok: outcome.ok,
      status: deliveryStatus,
      providerMessageId: outcome.providerMessageId,
      logId,
      error: outcome.errorMessage,
    };
  }

  return lastResult;
}

export async function sendAdminNotificationEmail(
  database: Database,
  bindings: Bindings,
  input: Omit<SendTemplatedEmailInput, "to">,
  deps: EmailServiceDeps = {},
): Promise<SendEmailResult> {
  const settings = await getEmailSettings(database, bindings);
  if (!settings.adminRecipients.length) {
    return {
      ok: false,
      status: "SKIPPED",
      providerMessageId: null,
      logId: null,
      error: "No ADMIN_NOTIFICATION_EMAIL configured.",
    };
  }
  return sendTemplatedEmail(database, bindings, {
    ...input,
    to: settings.adminRecipients,
  }, deps);
}

export async function sendTransactionalEmail(
  database: Database,
  bindings: Bindings,
  input: {
    to: string;
    subject: string;
    html: string;
    text: string;
    idempotencyKey?: string | undefined;
  },
  deps: EmailServiceDeps = {},
): Promise<SendEmailResult> {
  const cleanRecipient = validateEmailAddress(input.to);
  if (!cleanRecipient) {
    return { ok: false, status: "FAILED", providerMessageId: null, logId: null, error: "Invalid recipient email address." };
  }
  const settings = await getEmailSettings(database, bindings);
  const provider = resolveProvider(bindings, deps);
  const recipientHash = await hashEmailForLog(cleanRecipient);
  const recipientMasked = maskEmailAddress(cleanRecipient);

  if (!provider || !settings.enabled) {
    return {
      ok: false,
      status: "SKIPPED",
      providerMessageId: null,
      logId: null,
      error: "Email service is disabled or RESEND_API_KEY is missing.",
    };
  }

  const outcome = await provider.send({
    from: `${settings.fromName} <${settings.fromAddress}>`,
    to: [cleanRecipient],
    replyTo: settings.replyTo,
    subject: stripHeaderNewlines(input.subject),
    html: input.html,
    text: input.text,
    idempotencyKey: input.idempotencyKey,
  });

  const status: DeliveryStatus = outcome.ok ? "SENT" : "FAILED";
  const logId = await recordEmailLog(database, {
    adminUserId: null,
    templateKey: "custom_transactional",
    eventName: "email.transactional",
    recipientMasked,
    recipientHash,
    subject: stripHeaderNewlines(input.subject),
    deliveryStatus: status,
    providerMessageId: outcome.providerMessageId,
    idempotencyKey: input.idempotencyKey,
    errorSummary: outcome.errorMessage,
    retryCount: Math.max(0, outcome.attempts - 1),
  });

  return { ok: outcome.ok, status, providerMessageId: outcome.providerMessageId, logId, error: outcome.errorMessage };
}

export async function dispatchEmailBackground(
  context: Context<ApiEnv>,
  work: Promise<unknown>,
): Promise<void> {
  const guarded = work.catch((reason) => {
    console.error("Background email dispatch error", reason instanceof Error ? reason.message : "unknown");
  });
  try {
    context.executionCtx.waitUntil(guarded);
  } catch {
    await guarded;
  }
}

export async function getEmailLogs(
  database: Database,
  filters: { status?: string | undefined; templateKey?: string | undefined; limit?: number | undefined } = {},
): Promise<EmailLogEntry[]> {
  const rows = await database
    .select()
    .from(adminAuditLogs)
    .where(eq(adminAuditLogs.resource, "email"))
    .orderBy(desc(adminAuditLogs.createdAt))
    .limit(Math.min(200, Math.max(10, filters.limit ?? 100)));

  const mapped: EmailLogEntry[] = rows.map((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      event: row.event,
      templateKey: String(meta.templateKey ?? ""),
      eventName: String(meta.eventName ?? row.event),
      recipientMasked: String(meta.recipientMasked ?? "***"),
      subject: String(meta.subject ?? ""),
      deliveryStatus: (String(meta.deliveryStatus ?? row.outcome ?? "SENT")) as DeliveryStatus,
      providerMessageId: typeof meta.providerMessageId === "string" ? meta.providerMessageId : null,
      errorSummary: typeof meta.errorSummary === "string" ? meta.errorSummary : null,
      retryCount: typeof meta.retryCount === "number" ? meta.retryCount : 0,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    };
  });

  return mapped.filter((entry) => {
    if (filters.status && filters.status !== "ALL" && entry.deliveryStatus !== filters.status) return false;
    if (filters.templateKey && filters.templateKey !== "ALL" && entry.templateKey !== filters.templateKey) return false;
    return true;
  });
}

export async function getEmailOverview(database: Database, bindings: Bindings) {
  const [settings, logs] = await Promise.all([
    getEmailSettings(database, bindings),
    getEmailLogs(database, { limit: 200 }),
  ]);

  const counts = {
    total: logs.length,
    sent: logs.filter((l) => l.deliveryStatus === "SENT").length,
    delivered: logs.filter((l) => l.deliveryStatus === "DELIVERED").length,
    delayed: logs.filter((l) => l.deliveryStatus === "DELAYED").length,
    bounced: logs.filter((l) => l.deliveryStatus === "BOUNCED").length,
    complained: logs.filter((l) => l.deliveryStatus === "COMPLAINED").length,
    failed: logs.filter((l) => l.deliveryStatus === "FAILED").length,
    skipped: logs.filter((l) => l.deliveryStatus === "SKIPPED").length,
  };

  return {
    settings,
    counts,
    recentLogs: logs.slice(0, 12),
  };
}

export async function retryEmailLog(
  database: Database,
  bindings: Bindings,
  logId: string,
  overrideRecipient: string | undefined,
  adminUserId: string,
  deps: EmailServiceDeps = {},
): Promise<SendEmailResult> {
  const [row] = await database
    .select()
    .from(adminAuditLogs)
    .where(and(eq(adminAuditLogs.id, logId), eq(adminAuditLogs.resource, "email")))
    .limit(1);

  if (!row) {
    return { ok: false, status: "FAILED", providerMessageId: null, logId: null, error: "Email log record not found." };
  }
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const currentStatus = String(meta.deliveryStatus ?? row.outcome);
  if (currentStatus === "BOUNCED" || currentStatus === "COMPLAINED" || currentStatus === "DELIVERED") {
    return {
      ok: false,
      status: "SKIPPED",
      providerMessageId: null,
      logId: null,
      error: `Logs with status ${currentStatus} are not eligible for automatic retry.`,
    };
  }

  const templateKey = String(meta.templateKey ?? "") as EmailTemplateKey;
  if (!EMAIL_TEMPLATE_KEYS.includes(templateKey)) {
    return { ok: false, status: "FAILED", providerMessageId: null, logId: null, error: "Unsupported template for retry." };
  }

  const recipient = overrideRecipient ? validateEmailAddress(overrideRecipient) : null;
  if (!recipient) {
    return {
      ok: false,
      status: "FAILED",
      providerMessageId: null,
      logId: null,
      error: "Full recipient email is not stored for privacy; supply a verified target email to retry.",
    };
  }

  let parsedVars: Record<string, string> = { ...EMAIL_EVENT_CATALOG[templateKey].sampleVars };
  if (typeof meta.variablesJson === "string" && meta.variablesJson) {
    try {
      parsedVars = { ...parsedVars, ...(JSON.parse(meta.variablesJson) as Record<string, string>) };
    } catch {
      // Fallback to template defaults
    }
  }

  return sendTemplatedEmail(database, bindings, {
    to: recipient,
    templateKey,
    variables: parsedVars,
    idempotencyKey: `retry:${logId}:${Date.now()}`,
    adminUserId,
  }, deps);
}

const WEBHOOK_STATUS_MAP: Record<string, DeliveryStatus> = {
  "email.sent": "SENT",
  "email.delivered": "DELIVERED",
  "email.delivery_delayed": "DELAYED",
  "email.bounced": "BOUNCED",
  "email.complained": "COMPLAINED",
  "email.failed": "FAILED",
};

export async function handleResendWebhook(
  database: Database,
  bindings: Bindings,
  input: {
    rawBody: string;
    svixId: string | undefined;
    svixTimestamp: string | undefined;
    svixSignature: string | undefined;
    nowSeconds?: number | undefined;
  },
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const secret = bindings.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return {
      statusCode: 503,
      body: { success: false, error: { code: "WEBHOOK_NOT_CONFIGURED", message: "Webhook secret is not configured." } },
    };
  }

  const verified = await verifyResendWebhookSignature({
    secret,
    rawBody: input.rawBody,
    svixId: input.svixId,
    svixTimestamp: input.svixTimestamp,
    svixSignature: input.svixSignature,
    nowSeconds: input.nowSeconds,
  });
  if (!verified || !input.svixId) {
    return {
      statusCode: 401,
      body: { success: false, error: { code: "INVALID_SIGNATURE", message: "Invalid webhook signature." } },
    };
  }

  // Deduplicate webhook delivery by svix-id
  const [dupWebhook] = await database
    .select({ id: adminAuditLogs.id })
    .from(adminAuditLogs)
    .where(and(eq(adminAuditLogs.resource, "email_webhook"), eq(adminAuditLogs.resourceId, input.svixId)))
    .limit(1);
  if (dupWebhook) {
    return { statusCode: 200, body: { success: true, duplicate: true } };
  }

  let payload: { type?: string; data?: { email_id?: string; to?: string[] } } = {};
  try {
    payload = JSON.parse(input.rawBody) as typeof payload;
  } catch {
    return {
      statusCode: 400,
      body: { success: false, error: { code: "INVALID_PAYLOAD", message: "Malformed webhook JSON." } },
    };
  }

  const eventType = payload.type ?? "";
  const nextStatus = WEBHOOK_STATUS_MAP[eventType];
  const emailId = payload.data?.email_id;

  await database.insert(adminAuditLogs).values({
    adminUserId: null,
    event: `webhook.${eventType || "unknown"}`.slice(0, 120),
    resource: "email_webhook",
    resourceId: input.svixId.slice(0, 160),
    outcome: "SUCCESS",
    metadata: { emailId: emailId ?? null, eventType },
  });

  if (nextStatus && emailId) {
    const [existingLog] = await database
      .select()
      .from(adminAuditLogs)
      .where(and(eq(adminAuditLogs.resource, "email"), eq(adminAuditLogs.resourceId, emailId)))
      .limit(1);

    if (existingLog) {
      const prevMeta = (existingLog.metadata ?? {}) as Record<string, string | number | boolean | null>;
      await database
        .update(adminAuditLogs)
        .set({
          outcome: nextStatus,
          metadata: {
            ...prevMeta,
            deliveryStatus: nextStatus,
            webhookEventType: eventType,
            webhookUpdatedAt: new Date().toISOString(),
          },
        })
        .where(eq(adminAuditLogs.id, existingLog.id));

      const recipientHash = typeof prevMeta.recipientHash === "string" ? prevMeta.recipientHash : null;
      if (recipientHash && (nextStatus === "BOUNCED" || nextStatus === "COMPLAINED")) {
        await addEmailSuppression(database, recipientHash, nextStatus);
      }
    }
  }

  return { statusCode: 200, body: { success: true, statusUpdated: Boolean(nextStatus && emailId) } };
}

export async function testResendConnection(bindings: Bindings, deps: EmailServiceDeps = {}) {
  const provider = resolveProvider(bindings, deps);
  if (!provider) {
    return { ok: false, detail: "RESEND_API_KEY is not configured in the API Worker." };
  }
  return provider.verifyConnection();
}
