import type { AdminPermissionKey } from "@imperiial/types";
import type { CloudflareRateLimitBinding, KvNamespaceLike } from "./lib/rate-limit";

export type Bindings = {
  DATABASE_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  ADMIN_WEB_ORIGIN?: string;
  PUBLIC_WEB_ORIGIN?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  R2_PUBLIC_BASE_URL?: string;
  RESEND_API_KEY?: string;
  RESEND_WEBHOOK_SECRET?: string;
  EMAIL_FROM_NAME?: string;
  EMAIL_FROM_ADDRESS?: string;
  EMAIL_REPLY_TO?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
  EMAIL_ENABLED?: string;
  CROSS_SITE_COOKIES?: string;
  PORT?: string;
  RATE_LIMITER?: CloudflareRateLimitBinding;
  RATE_LIMIT_KV?: KvNamespaceLike;
};

export type AdminPrincipal = {
  id: string;
  email: string;
  displayName: string | null;
  roles: string[];
  permissions: AdminPermissionKey[];
};

export type OwnerPrincipal = {
  id: string;
  email: string;
  displayName: string | null;
  companyRole: string;
};

export type Variables = {
  admin: AdminPrincipal;
  adminSessionId: string;
  owner: OwnerPrincipal;
  ownerSessionId: string;
};

export type ApiEnv = { Bindings: Bindings; Variables: Variables };
