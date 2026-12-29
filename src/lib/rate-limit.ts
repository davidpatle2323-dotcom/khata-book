import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { AppError } from "./api-response";
import { logger } from "./logger";

interface LimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

type LimiterBucket = "auth" | "export" | "upload" | "api";

const BUCKET_CONFIG: Record<
  LimiterBucket,
  { max: number; windowSeconds: number }
> = {
  auth: { max: 10, windowSeconds: 60 },
  export: { max: 15, windowSeconds: 60 },
  upload: { max: 20, windowSeconds: 60 },
  api: { max: 120, windowSeconds: 60 },
};

const MAX_MEMORY_KEYS = 10_000;
const memoryStore = new Map<string, number[]>();

function memoryRateLimit(
  bucket: LimiterBucket,
  identifier: string
): LimitResult {
  const config = BUCKET_CONFIG[bucket];
  const now = Date.now();
  const windowStart = now - config.windowSeconds * 1000;
  const key = `${bucket}:${identifier}`;

  if (memoryStore.size >= MAX_MEMORY_KEYS && !memoryStore.has(key)) {
    const oldestKey = memoryStore.keys().next().value;
    if (oldestKey) memoryStore.delete(oldestKey);
  }

  const hits = (memoryStore.get(key) ?? []).filter((ts) => ts > windowStart);

  if (hits.length >= config.max) {
    memoryStore.set(key, hits);
    return {
      allowed: false,
      limit: config.max,
      remaining: 0,
      resetAt: (hits[0] ?? now) + config.windowSeconds * 1000,
    };
  }

  hits.push(now);
  memoryStore.set(key, hits);

  return {
    allowed: true,
    limit: config.max,
    remaining: Math.max(0, config.max - hits.length),
    resetAt: now + config.windowSeconds * 1000,
  };
}

let upstashLimiters: Partial<Record<LimiterBucket, Ratelimit>> | null = null;

function getUpstashLimiter(bucket: LimiterBucket): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  if (!upstashLimiters) {
    const redis = new Redis({ url, token });
    upstashLimiters = {
      auth: new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(
          BUCKET_CONFIG.auth.max,
          `${BUCKET_CONFIG.auth.windowSeconds} s`
        ),
        prefix: "khata:rl:auth",
      }),
      export: new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(
          BUCKET_CONFIG.export.max,
          `${BUCKET_CONFIG.export.windowSeconds} s`
        ),
        prefix: "khata:rl:export",
      }),
      upload: new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(
          BUCKET_CONFIG.upload.max,
          `${BUCKET_CONFIG.upload.windowSeconds} s`
        ),
        prefix: "khata:rl:upload",
      }),
      api: new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(
          BUCKET_CONFIG.api.max,
          `${BUCKET_CONFIG.api.windowSeconds} s`
        ),
        prefix: "khata:rl:api",
      }),
    };
  }

  return upstashLimiters[bucket] ?? null;
}

export async function checkRateLimit(
  bucket: LimiterBucket,
  identifier: string
): Promise<LimitResult> {
  const upstash = getUpstashLimiter(bucket);
  if (!upstash) {
    return memoryRateLimit(bucket, identifier);
  }

  try {
    const res = await upstash.limit(identifier);
    return {
      allowed: res.success,
      limit: res.limit,
      remaining: res.remaining,
      resetAt: res.reset,
    };
  } catch (error) {
    logger.warn("Upstash rate limit unavailable; falling back to memory", {
      bucket,
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return memoryRateLimit(bucket, identifier);
  }
}

export async function enforceRateLimit(
  bucket: LimiterBucket,
  identifier: string
): Promise<void> {
  const result = await checkRateLimit(bucket, identifier);
  if (!result.allowed) {
    const retryAfter = Math.max(
      1,
      Math.ceil((result.resetAt - Date.now()) / 1000)
    );
    throw new AppError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please try again shortly.",
      { retryAfterSeconds: retryAfter }
    );
  }
}
