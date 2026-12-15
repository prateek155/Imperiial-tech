import { stripHeaderNewlines } from "./email-validation";

export type ProviderSendInput = {
  from: string;
  to: string[];
  replyTo?: string | undefined;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string | undefined;
  tags?: Array<{ name: string; value: string }> | undefined;
};

export type ProviderSendResult = {
  ok: boolean;
  providerMessageId: string | null;
  statusCode: number;
  errorMessage?: string | undefined;
  retryable: boolean;
  attempts: number;
};

export interface EmailProviderAdapter {
  send(input: ProviderSendInput): Promise<ProviderSendResult>;
  verifyConnection(): Promise<{ ok: boolean; detail: string }>;
}

export class ResendEmailProvider implements EmailProviderAdapter {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(input: ProviderSendInput): Promise<ProviderSendResult> {
    const cleanSubject = stripHeaderNewlines(input.subject);
    const payload: Record<string, unknown> = {
      from: stripHeaderNewlines(input.from),
      to: input.to.map(stripHeaderNewlines),
      subject: cleanSubject,
      html: input.html,
      text: input.text,
    };
    if (input.replyTo) payload.reply_to = stripHeaderNewlines(input.replyTo);
    if (input.tags?.length) payload.tags = input.tags;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
    if (input.idempotencyKey) {
      headers["Idempotency-Key"] = input.idempotencyKey.slice(0, 128);
    }

    let attempts = 0;
    const maxAttempts = 2; // Keep Worker latency bounded: at most 1 retry on transient 5xx/network failure.

    while (attempts < maxAttempts) {
      attempts += 1;
      try {
        const response = await this.fetchFn("https://api.resend.com/emails", {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });
        const body = await response.json().catch(() => ({})) as { id?: string; message?: string; name?: string };
        if (response.ok && typeof body.id === "string") {
          return {
            ok: true,
            providerMessageId: body.id,
            statusCode: response.status,
            retryable: false,
            attempts,
          };
        }

        const retryable = response.status === 429 || response.status >= 500;
        const result: ProviderSendResult = {
          ok: false,
          providerMessageId: null,
          statusCode: response.status,
          errorMessage: body.message || body.name || `Resend returned HTTP ${response.status}.`,
          retryable,
          attempts,
        };
        if (!retryable || attempts >= maxAttempts) {
          return result;
        }
      } catch (reason) {
        if (attempts >= maxAttempts) {
          return {
            ok: false,
            providerMessageId: null,
            statusCode: 0,
            errorMessage: reason instanceof Error ? reason.message : "Network error reaching Resend API.",
            retryable: true,
            attempts,
          };
        }
      }
    }

    return {
      ok: false,
      providerMessageId: null,
      statusCode: 0,
      errorMessage: "Email delivery attempts exhausted.",
      retryable: true,
      attempts,
    };
  }

  async verifyConnection(): Promise<{ ok: boolean; detail: string }> {
    try {
      const response = await this.fetchFn("https://api.resend.com/domains", {
        method: "GET",
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });
      if (response.ok) {
        return { ok: true, detail: "Resend API credentials verified." };
      }
      return { ok: false, detail: `Resend verification failed (HTTP ${response.status}).` };
    } catch {
      return { ok: false, detail: "Could not reach Resend API." };
    }
  }
}

function decodeBase64Bytes(input: string): Uint8Array {
  const binary = atob(input);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies Resend (Svix) webhook HMAC-SHA256 signatures using Workers WebCrypto.
 * Rejects stale (>5 min) timestamps and unsigned/forged requests.
 */
export async function verifyResendWebhookSignature(input: {
  secret: string;
  rawBody: string;
  svixId: string | undefined;
  svixTimestamp: string | undefined;
  svixSignature: string | undefined;
  nowSeconds?: number | undefined;
}): Promise<boolean> {
  if (!input.secret || !input.svixId || !input.svixTimestamp || !input.svixSignature) {
    return false;
  }

  const ts = Number.parseInt(input.svixTimestamp, 10);
  if (!Number.isFinite(ts)) return false;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > 300) {
    return false;
  }

  const secretKeyPart = input.secret.startsWith("whsec_") ? input.secret.slice(6) : input.secret;
  let keyBytes: Uint8Array;
  try {
    keyBytes = decodeBase64Bytes(secretKeyPart);
  } catch {
    return false;
  }

  const signedContent = `${input.svixId}.${input.svixTimestamp}.${input.rawBody}`;
  const keyBuffer = new Uint8Array(keyBytes).buffer;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expectedMac = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(signedContent));
  const expectedB64 = encodeBase64(new Uint8Array(expectedMac));

  const signatures = input.svixSignature
    .split(" ")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const sig of signatures) {
    const [version, value] = sig.split(",", 2);
    if (version === "v1" && value && constantTimeEquals(value, expectedB64)) {
      return true;
    }
  }
  return false;
}
