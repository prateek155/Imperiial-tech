import assert from "node:assert/strict";
import test from "node:test";
import { getTableName, type Table } from "drizzle-orm";
import { Hono } from "hono";
import type { Database } from "@imperiial/database";
import type { ApiEnv, Bindings } from "../src/env";
import app from "../src/index";
import { EMAIL_EVENT_CATALOG } from "../src/lib/email/email-events";
import { renderEmailTemplate } from "../src/lib/email/email-renderer";
import {
  getEmailLogs,
  handleResendWebhook,
  previewEmailTemplate,
  retryEmailLog,
  sendAdminNotificationEmail,
  sendTemplatedEmail,
} from "../src/lib/email/email-service";
import { DEFAULT_EMAIL_TEMPLATES } from "../src/lib/email/email-templates";
import { validateEmailAddress } from "../src/lib/email/email-validation";
import {
  ResendEmailProvider,
  type EmailProviderAdapter,
  type ProviderSendInput,
  type ProviderSendResult,
} from "../src/lib/email/resend-provider";
import { createOwnerPortalRoutes } from "../src/routes/owner-portal";

function snakeToCamel(value: string): string {
  return value.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

type Predicate =
  | { kind: "eq"; table: string; field: string; value: unknown }
  | { kind: "isNull"; table: string; field: string };

function extractPredicates(expr: unknown): Predicate[] {
  if (!expr || typeof expr !== "object") return [];
  const chunks = (expr as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) return [];
  const out: Predicate[] = [];
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (chunk && typeof chunk === "object" && "queryChunks" in chunk) {
      out.push(...extractPredicates(chunk));
      continue;
    }
    if (chunk && typeof chunk === "object" && "name" in chunk && "table" in chunk) {
      const col = chunk as { name: string; table: Table };
      const table = getTableName(col.table);
      const field = snakeToCamel(col.name);
      const opChunk = chunks[i + 1] as { value?: string[] } | undefined;
      const opText = Array.isArray(opChunk?.value) ? opChunk.value.join("").trim() : "";
      const valChunk = chunks[i + 2] as { value?: unknown } | undefined;
      if (opText.includes("is null")) out.push({ kind: "isNull", table, field });
      else if (opText === "=" && valChunk && "value" in valChunk) out.push({ kind: "eq", table, field, value: valChunk.value });
    }
  }
  return out;
}

function createEmailMockDb() {
  type Row = Record<string, unknown>;
  const tables = {
    website_settings: [] as Row[],
    admin_audit_logs: [] as Row[],
    startup_owners: [] as Row[],
    startup_owner_sessions: [] as Row[],
    startups: [] as Row[],
    media_assets: [] as Row[],
    city_plots: [] as Row[],
    city_plot_history: [] as Row[],
    city_districts: [] as Row[],
  };

  function getRows(table: Table): Row[] {
    const dict = tables as Record<string, Row[]>;
    const name = getTableName(table);
    if (!dict[name]) dict[name] = [];
    return dict[name];
  }

  function matches(row: Row, tableName: string, preds: Predicate[]) {
    for (const p of preds) {
      if (p.table !== tableName) continue;
      if (p.kind === "isNull" && row[p.field] !== null && row[p.field] !== undefined) return false;
      if (p.kind === "eq" && row[p.field] !== p.value) return false;
    }
    return true;
  }

  const db = {
    tables,
    select(selection?: Record<string, { name: string; table: Table }>) {
      let fromTable: Table | null = null;
      let whereExpr: unknown = null;
      let maxRows: number | null = null;
      const execute = async () => {
        if (!fromTable) return [];
        const tblName = getTableName(fromTable);
        const preds = extractPredicates(whereExpr);
        const rows = getRows(fromTable).filter((r) => matches(r, tblName, preds));
        const sliced = maxRows !== null ? rows.slice(0, maxRows) : rows;
        if (!selection) return sliced.map((r) => ({ ...r }));
        return sliced.map((r) => {
          const obj: Row = {};
          for (const [alias, col] of Object.entries(selection)) {
            obj[alias] = r[snakeToCamel(col.name)];
          }
          return obj;
        });
      };
      const chain = {
        from(t: Table) { fromTable = t; return chain; },
        where(e: unknown) { whereExpr = e; return chain; },
        orderBy() { return chain; },
        limit(n: number) { maxRows = n; return execute(); },
        then<TResult1 = Row[]>(onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null) {
          return execute().then(onfulfilled ?? undefined);
        },
      };
      return chain;
    },
    insert(table: Table) {
      return {
        values(val: Row) {
          const rec: Row = {
            id: crypto.randomUUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            verified: false,
            isPublished: false,
            applicationStatus: "PENDING",
            ...val,
          };
          getRows(table).unshift(rec);
          return {
            async returning() { return [{ ...rec }]; },
          };
        },
      };
    },
    update(table: Table) {
      let patch: Row = {};
      let whereExpr: unknown = null;
      const run = async () => {
        const tblName = getTableName(table);
        const preds = extractPredicates(whereExpr);
        const out: Row[] = [];
        for (const r of getRows(table)) {
          if (matches(r, tblName, preds)) {
            Object.assign(r, patch);
            out.push({ ...r });
          }
        }
        return out;
      };
      return {
        set(v: Row) {
          patch = v;
          return {
            where(e: unknown) {
              whereExpr = e;
              return {
                returning() { return run(); },
                then<TResult1 = Row[]>(onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null) {
                  return run().then(onfulfilled ?? undefined);
                },
              };
            },
          };
        },
      };
    },
    async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      return fn(db as unknown);
    },
  };
  return db;
}

class MockEmailProvider implements EmailProviderAdapter {
  public sent: ProviderSendInput[] = [];
  public failNext = false;

  async send(input: ProviderSendInput): Promise<ProviderSendResult> {
    if (this.failNext) {
      this.failNext = false;
      return {
        ok: false,
        providerMessageId: null,
        statusCode: 500,
        errorMessage: "Simulated Resend outage",
        retryable: true,
        attempts: 2,
      };
    }
    this.sent.push(input);
    return {
      ok: true,
      providerMessageId: `re_msg_${this.sent.length}`,
      statusCode: 200,
      retryable: false,
      attempts: 1,
    };
  }

  async verifyConnection() {
    return { ok: true, detail: "Mock provider verified" };
  }
}

async function signSvixPayload(secret: string, svixId: string, timestamp: string, rawBody: string): Promise<string> {
  const b64 = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const bin = atob(b64);
  const keyBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) keyBytes[i] = bin.charCodeAt(i);

  const key = await crypto.subtle.importKey("raw", keyBytes.buffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${svixId}.${timestamp}.${rawBody}`));
  let out = "";
  for (const byte of new Uint8Array(sig)) out += String.fromCharCode(byte);
  return `v1,${btoa(out)}`;
}

const baseBindings: Bindings = {
  DATABASE_URL: "postgres://offline:5432/imperiial",
  FIREBASE_PROJECT_ID: "demo-project",
  ADMIN_WEB_ORIGIN: "https://imperiial.tech",
  PUBLIC_WEB_ORIGIN: "https://imperiial.tech",
  EMAIL_ENABLED: "true",
  EMAIL_FROM_NAME: "Imperiial.tech",
  EMAIL_FROM_ADDRESS: "noreply@imperiial.tech",
  EMAIL_REPLY_TO: "support@imperiial.tech",
  ADMIN_NOTIFICATION_EMAIL: "admin@imperiial.tech",
  RESEND_API_KEY: "re_test_key",
  RESEND_WEBHOOK_SECRET: "whsec_dGVzdC1zZWNyZXQta2V5LWZvci1obWFjLTI1Ng==",
};

test("Email validation prevents header injection and validates addresses cleanly", () => {
  assert.equal(validateEmailAddress("User@Imperiial.tech"), "user@imperiial.tech");
  assert.equal(validateEmailAddress("bad\r\nbcc:evil@x.com"), null);
  assert.equal(validateEmailAddress("<script>@evil.com"), null);
  assert.equal(validateEmailAddress("not-an-email"), null);
});

test("Email HTML renderer escapes XSS payloads and produces HTML + plain text", () => {
  const rendered = renderEmailTemplate(DEFAULT_EMAIL_TEMPLATES.contact_confirmation, {
    ownerName: '<script>alert("xss")</script>',
    subject: "Urgent <b>Quote</b>",
    submissionReference: "INQ-1234",
    dashboardUrl: "javascript:alert(1)",
    supportEmail: "support@imperiial.tech",
  });
  assert.ok(!rendered.html.includes("<script>"));
  assert.ok(rendered.html.includes("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
  assert.ok(!rendered.html.includes("javascript:alert"));
  assert.ok(rendered.text.includes("INQ-1234"));
});

test("Centralized email service handles disabled/missing key, sends via mock, prevents duplicates, and handles retries", async () => {
  const db = createEmailMockDb();
  const provider = new MockEmailProvider();

  // 1. Missing RESEND_API_KEY & disabled state -> returns SKIPPED cleanly
  const disabledOutcome = await sendTemplatedEmail(
    db as unknown as Database,
    { ...baseBindings, RESEND_API_KEY: "", EMAIL_ENABLED: "false" },
    {
      to: "founder@orbit.example",
      templateKey: "welcome",
      variables: { ownerName: "Aarav", dashboardUrl: "https://imperiial.tech/startup-hub/portal" },
    },
  );
  assert.equal(disabledOutcome.ok, false);
  assert.equal(disabledOutcome.status, "SKIPPED");

  // 2. Missing required template variables -> fails safely
  const missingVars = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    { to: "founder@orbit.example", templateKey: "startup_approved", variables: { ownerName: "Aarav" } },
    { provider },
  );
  assert.equal(missingVars.ok, false);
  assert.equal(provider.sent.length, 0);

  // 3. Successful send + idempotency duplicate prevention
  const sent1 = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    {
      to: "founder@orbit.example",
      templateKey: "welcome",
      variables: { ownerName: "Aarav", dashboardUrl: "https://imperiial.tech/startup-hub/portal" },
      idempotencyKey: "welcome:user-1",
    },
    { provider },
  );
  assert.equal(sent1.ok, true);
  assert.equal(sent1.status, "SENT");
  assert.equal(provider.sent.length, 1);

  const dup = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    {
      to: "founder@orbit.example",
      templateKey: "welcome",
      variables: { ownerName: "Aarav", dashboardUrl: "https://imperiial.tech/startup-hub/portal" },
      idempotencyKey: "welcome:user-1",
    },
    { provider },
  );
  assert.equal(dup.duplicate, true);
  assert.equal(provider.sent.length, 1);

  // 4. Provider failure -> stores FAILED log -> retry succeeds
  provider.failNext = true;
  const failed = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    {
      to: "founder@orbit.example",
      templateKey: "startup_application_received",
      variables: {
        ownerName: "Aarav",
        startupName: "Orbit AI",
        applicationStatus: "PENDING",
        dashboardUrl: "https://imperiial.tech/startup-hub/portal",
      },
    },
    { provider },
  );
  assert.equal(failed.ok, false);
  assert.equal(failed.status, "FAILED");
  assert.ok(failed.logId);

  const retried = await retryEmailLog(
    db as unknown as Database,
    baseBindings,
    failed.logId,
    "founder@orbit.example",
    "admin-1",
    { provider },
  );
  assert.equal(retried.ok, true);
  assert.equal(provider.sent.length, 2);

  // 5. Resend HTTP provider performs 1 retry on 500 error using injected fetch
  let fetchCalls = 0;
  const httpProvider = new ResendEmailProvider("re_live_mock", (async () => {
    fetchCalls += 1;
    if (fetchCalls === 1) return new Response(JSON.stringify({ message: "Temp error" }), { status: 500 });
    return new Response(JSON.stringify({ id: "re_ok_2" }), { status: 200 });
  }) as typeof fetch);
  const httpRes = await httpProvider.send({
    from: "Imperiial.tech <noreply@imperiial.tech>",
    to: ["test@imperiial.tech"],
    subject: "Hello",
    html: "<p>Hi</p>",
    text: "Hi",
  });
  assert.equal(httpRes.ok, true);
  assert.equal(httpRes.attempts, 2);
});

test("Resend webhook verification rejects forged signatures, deduplicates events, and suppresses bounced addresses", async () => {
  const db = createEmailMockDb();
  const provider = new MockEmailProvider();

  const sent = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    {
      to: "bounced@orbit.example",
      templateKey: "welcome",
      variables: { ownerName: "Sam", dashboardUrl: "https://imperiial.tech/startup-hub/portal" },
    },
    { provider },
  );
  assert.equal(sent.ok, true);
  assert.ok(sent.providerMessageId);

  const nowTs = String(Math.floor(Date.now() / 1000));
  const bounceBody = JSON.stringify({
    type: "email.bounced",
    data: { email_id: sent.providerMessageId, to: ["bounced@orbit.example"] },
  });

  // Reject forged signature
  const forged = await handleResendWebhook(db as unknown as Database, baseBindings, {
    rawBody: bounceBody,
    svixId: "msg_forged",
    svixTimestamp: nowTs,
    svixSignature: "v1,invalidSignatureBase64",
  });
  assert.equal(forged.statusCode, 401);

  // Valid signature updates status to BOUNCED and adds suppression
  const validSig = await signSvixPayload(baseBindings.RESEND_WEBHOOK_SECRET!, "msg_bounce_1", nowTs, bounceBody);
  const validWebhook = await handleResendWebhook(db as unknown as Database, baseBindings, {
    rawBody: bounceBody,
    svixId: "msg_bounce_1",
    svixTimestamp: nowTs,
    svixSignature: validSig,
  });
  assert.equal(validWebhook.statusCode, 200);
  assert.equal(validWebhook.body.statusUpdated, true);

  // Duplicate svix-id handled idempotently
  const dupWebhook = await handleResendWebhook(db as unknown as Database, baseBindings, {
    rawBody: bounceBody,
    svixId: "msg_bounce_1",
    svixTimestamp: nowTs,
    svixSignature: validSig,
  });
  assert.equal(dupWebhook.statusCode, 200);
  assert.equal(dupWebhook.body.duplicate, true);

  // Subsequent send to bounced address is suppressed (never calls Resend)
  const beforeCount = provider.sent.length;
  const suppressedSend = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    {
      to: "bounced@orbit.example",
      templateKey: "startup_approved",
      variables: {
        ownerName: "Sam",
        startupName: "TestCo",
        applicationStatus: "APPROVED",
        dashboardUrl: "https://imperiial.tech/startup-hub/portal",
      },
    },
    { provider },
  );
  assert.equal(suppressedSend.status, "SKIPPED");
  assert.equal(provider.sent.length, beforeCount);

  const logs = await getEmailLogs(db as unknown as Database, { status: "BOUNCED" });
  assert.equal(logs.length, 1);
});

test("Owner Portal triggers Welcome, Admin New Owner, and Application Received emails", async () => {
  const db = createEmailMockDb();
  const provider = new MockEmailProvider();
  const api = new Hono<ApiEnv>();
  const ownerRoutes = createOwnerPortalRoutes({
    getDb: () => db as unknown as Database,
    verifyToken: async () => ({
      uid: "owner-email-test-uid",
      email: "aria@nova.example",
      emailVerified: true,
      displayName: "Aria Chen",
    }),
    emailProvider: provider,
  });
  api.route("/api/v1/owner", ownerRoutes);

  const regRes = await api.request("https://imperiial.tech/api/v1/owner/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Request": "1" },
    body: JSON.stringify({ idToken: "valid-firebase-token-123", displayName: "Aria Chen", createIfMissing: true }),
  }, baseBindings);
  assert.equal(regRes.status, 200);

  // Welcome sent to Aria + New Owner alert sent to admin@imperiial.tech
  assert.equal(provider.sent.length, 2);
  assert.ok(provider.sent.some((m) => m.to.includes("aria@nova.example") && m.subject.includes("Welcome")));
  assert.ok(provider.sent.some((m) => m.to.includes("admin@imperiial.tech") && m.subject.includes("[Admin]")));

  // Preview + Admin notification test
  const preview = await previewEmailTemplate(db as unknown as Database, baseBindings, "admin_contact_inquiry", EMAIL_EVENT_CATALOG.admin_contact_inquiry.sampleVars);
  assert.equal(preview.valid, true);
  assert.ok(preview.html.includes("INQ-9F31A2"));
  assert.ok(preview.html.includes("priya@example.com"));

  const supportInboxInquiry = await sendTemplatedEmail(
    db as unknown as Database,
    baseBindings,
    {
      to: ["support@imperiialco.tech"],
      replyTo: "visitor@example.com",
      templateKey: "admin_contact_inquiry",
      variables: {
        ownerName: "Rohan",
        ownerEmail: "visitor@example.com",
        subject: "Need Website Redesign",
        reason: "Requested service: UI/UX Design\n\nLooking for a redesign.",
        submissionReference: "INQ-TEST01",
        dashboardUrl: "https://imperiialco.tech/admin/website/inquiries",
      },
    },
    { provider },
  );
  assert.equal(supportInboxInquiry.ok, true);
  const lastSupportEmail = provider.sent[provider.sent.length - 1];
  assert.equal(lastSupportEmail?.to[0], "support@imperiialco.tech");
  assert.equal(lastSupportEmail?.replyTo, "visitor@example.com");
  assert.ok(lastSupportEmail?.text.includes("UI/UX Design"));

  const adminNotify = await sendAdminNotificationEmail(
    db as unknown as Database,
    { ...baseBindings, ADMIN_NOTIFICATION_EMAIL: "" },
    {
      templateKey: "admin_system_alert",
      variables: EMAIL_EVENT_CATALOG.admin_system_alert.sampleVars,
    },
    { provider },
  );
  assert.equal(adminNotify.status, "SKIPPED");
});

test("Admin email management endpoints enforce RBAC and origin headers", async () => {
  const unauthOverview = await app.request("http://localhost/api/v1/admin/email/overview");
  assert.equal(unauthOverview.status, 401);

  const unauthLogs = await app.request("http://localhost/api/v1/admin/email/logs");
  assert.equal(unauthLogs.status, 401);

  const unverifiedMutation = await app.request("http://localhost/api/v1/admin/email/test-send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ templateKey: "welcome", to: "test@imperiial.tech", variables: {} }),
  });
  assert.equal(unverifiedMutation.status, 403);
});
