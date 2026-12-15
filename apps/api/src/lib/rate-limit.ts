export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export interface RateLimitStore {
  check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

export type KvNamespaceLike = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

export type CloudflareRateLimitBinding = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

export type RateLimitBindings = {
  RATE_LIMITER?: CloudflareRateLimitBinding | undefined;
  RATE_LIMIT_KV?: KvNamespaceLike | undefined;
};

export class KvRateLimitStore implements RateLimitStore {
  constructor(private readonly kv: KvNamespaceLike) {}

  async check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const bucket = Math.floor(nowSeconds / windowSeconds);
    const bucketKey = `rl:${key}:${bucket}`;
    const raw = await this.kv.get(bucketKey);
    const current = raw ? Number.parseInt(raw, 10) || 0 : 0;
    const retryAfterSeconds = Math.max(1, (bucket + 1) * windowSeconds - nowSeconds);

    if (current >= limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    const next = current + 1;
    await this.kv.put(bucketKey, String(next), { expirationTtl: windowSeconds + 60 });
    return {
      allowed: true,
      remaining: Math.max(0, limit - next),
      retryAfterSeconds,
    };
  }
}

export class CloudflareBindingRateLimitStore implements RateLimitStore {
  constructor(private readonly binding: CloudflareRateLimitBinding) {}

  async check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const outcome = await this.binding.limit({ key });
    return {
      allowed: outcome.success,
      remaining: outcome.success ? Math.max(0, limit - 1) : 0,
      retryAfterSeconds: outcome.success ? 0 : windowSeconds,
    };
  }
}

export async function hashRateLimitIp(ip: string, salt = "imperiial-rl"): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${ip}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export function resolveRateLimitStore(bindings: RateLimitBindings | undefined): RateLimitStore | null {
  if (bindings?.RATE_LIMITER) {
    return new CloudflareBindingRateLimitStore(bindings.RATE_LIMITER);
  }
  if (bindings?.RATE_LIMIT_KV) {
    return new KvRateLimitStore(bindings.RATE_LIMIT_KV);
  }
  return null;
}

/**
 * Checks a rolling/bucketed rate limit using a distributed Worker store (or test adapter).
 * Fails open if no distributed store is configured or if the store throws, so a degraded
 * rate-limit backend never locks out all legitimate users.
 */
export async function checkAuthRateLimit(
  bindings: RateLimitBindings | undefined,
  options: {
    scope: string;
    ip: string;
    limit: number;
    windowSeconds: number;
    storeOverride?: RateLimitStore | undefined;
  },
): Promise<RateLimitResult> {
  const store = options.storeOverride ?? resolveRateLimitStore(bindings);
  if (!store) {
    return { allowed: true, remaining: options.limit, retryAfterSeconds: 0 };
  }

  try {
    const ipHash = await hashRateLimitIp(options.ip);
    return await store.check(`${options.scope}:${ipHash}`, options.limit, options.windowSeconds);
  } catch (error) {
    console.error("Rate limit check failed; failing open to avoid global lockout", error);
    return { allowed: true, remaining: options.limit, retryAfterSeconds: 0 };
  }
}
