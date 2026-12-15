# Imperiial.tech Centralized Email System (Resend + Firebase)

## Architecture Overview

1. **Transactional & Notification Delivery (`apps/api/src/lib/email/`)**:
   - Uses **Resend REST API** (`https://api.resend.com/emails`) via Workers `fetch()` with `Idempotency-Key` headers and bounded 1x retry on transient 5xx/429 responses.
   - Non-blocking dispatch through `dispatchEmailBackground(context, work)` using `context.executionCtx.waitUntil(...)`.
   - Zero raw secrets in frontend code (`RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` stay strictly in Worker bindings/secrets).
   - Graceful disabled state when `EMAIL_ENABLED !== "true"` or `RESEND_API_KEY` is missing (logs `"SKIPPED"`, never pretends emails were sent).

2. **Firebase Authentication Emails**:
   - Email verification (`sendEmailVerification`) and password reset (`sendPasswordResetEmail`) remain Firebase-managed on `/startup-hub/portal` and `/admin/login`.
   - Configure sender branding and custom SMTP inside **Firebase Console -> Authentication -> Templates** (`Email address verification`, `Password reset`) and add `imperiial.tech` + `localhost` under **Authorized domains**.

3. **Storage Without Extra Schema Migration**:
   - Configuration (`email_config`), template text/subject overrides (`email_templates`), and bounce/complaint suppressions (`email_suppressions`) are stored in `website_settings`.
   - Masked delivery logs (`resource = "email"`) and webhook deduplication records (`resource = "email_webhook"`) are stored in `admin_audit_logs`.

4. **Outgoing Sending vs Inbound Support Replies**:
   - Resend outgoing delivery does **not** automatically host an inbox for `support@imperiial.tech`.
   - Transactional emails attach `Reply-To: support@imperiial.tech` (configurable in `/admin/email/settings`), so visitor/owner replies route to whatever external mailbox provider handles `imperiial.tech` MX records (e.g., Google Workspace, Zoho Mail, Cloudflare Email Routing).

## Required Worker Environment Variables & Secrets

- **Non-secret vars (`apps/api/wrangler.jsonc` / dashboard):**
  - `EMAIL_ENABLED` (`"true"` in production once DNS verified)
  - `EMAIL_FROM_NAME` (`"Imperiial.tech"`)
  - `EMAIL_FROM_ADDRESS` (`"noreply@imperiial.tech"`)
  - `EMAIL_REPLY_TO` (`"support@imperiial.tech"`)
  - `ADMIN_NOTIFICATION_EMAIL` (comma-separated admin alert recipients)
- **Worker secrets (`wrangler secret put`):**
  - `RESEND_API_KEY`
  - `RESEND_WEBHOOK_SECRET`

## Required DNS Records (Resend Domain Verification)

Add the exact records shown in Resend Dashboard -> Domains (`imperiial.tech`):
- **SPF (`TXT`)** on sending subdomain (e.g., `send.imperiial.tech` -> `v=spf1 include:amazonses.com ~all`)
- **DKIM (`TXT`)** `resend._domainkey.imperiial.tech` (public key from Resend)
- **MX** on Resend return-path subdomain (bounces)
- **DMARC (`TXT`)** `_dmarc.imperiial.tech` (e.g., `v=DMARC1; p=quarantine; rua=mailto:dmarc@imperiial.tech`)

## Webhook Endpoint Setup

- **Endpoint:** `POST https://imperiial.tech/api/v1/webhooks/resend`
- **Events to enable in Resend:** `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`
- Verified via Svix HMAC-SHA256 (`svix-id`, `svix-timestamp`, `svix-signature`) using `RESEND_WEBHOOK_SECRET`.
