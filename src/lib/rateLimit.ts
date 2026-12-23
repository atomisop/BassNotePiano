/**
 * STEP 20, RATE LIMITING, extended.
 *
 * Step 5 already solved this once, narrowly, inside verification.ts: count
 * recent rows in a table the action already writes to, over a time window,
 * using that table's own `createdAt`, no new schema, no Redis. That
 * comment explicitly called out not "standing up a new rate-limit table."
 * This is that same pattern, generalized into one reusable function instead
 * of copy-pasting the count-and-compare logic at every call site, "one
 * centralized rate-limit system," per the master doc, not six bespoke ones
 * that happen to look similar.
 *
 * Avatar upload links are limited with consumeRateLimit (avatar-upload:<user>, in account/actions.ts); lesson uploads are admin only.
 */

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export class RateLimitError extends Error {
  constructor(message = "You're doing that too often. Please wait a few minutes and try again.") {
    super(message);
    this.name = "RateLimitError";
  }
}

/** "about 12 minutes" / "about 2 hours": how long until a try is allowed again. */
export function waitWords(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return minutes === 1 ? "about a minute" : `about ${minutes} minutes`;
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? "about an hour" : `about ${hours} hours`;
}

/**
 * The refusal, saying when the person can try again (a "too many tries" with no time leaves them guessing). A message that
 * already names a time keeps its own wording.
 */
export function withWait(message: string | undefined, ms: number): string {
  const base = (message ?? "You're doing that too often.").replace(/\s*Please wait (a while|a few minutes)( and try again)?\.?$/i, "").trim();
  if (/\b(minute|hour|day)s?\b/i.test(base)) return base;
  return `${base.replace(/\.?$/, ".")} You can try again in ${waitWords(ms)}.`;
}

interface RateLimitOptions {
  /** Minutes of history to count. */
  windowMinutes: number;
  /** Requests allowed in that window before this throws. */
  max: number;
  /** Overrides the generic message with something specific to the action. */
  message?: string;
  /** The row's own "when did this happen" column. Defaults to `createdAt`,
   *  override for an action that updates an existing row rather than
   *  inserting a new one each time (e.g. payment resubmission touches
   *  `submittedAt`, not `createdAt`, on an already-existing row). */
  timestampField?: string;
}

/**
 * Throws RateLimitError if `count(where + recent timestamp)` has already hit
 * `max` within `windowMinutes`. `count` is a bound Prisma delegate method,
 * pass `prisma.message.count` itself, not a call to it, so this stays
 * table-agnostic instead of taking a model name and switching on it.
 */
export async function assertRateLimit(
  count: (args: { where: Record<string, unknown> }) => Promise<number>,
  where: Record<string, unknown>,
  { windowMinutes, max, message, timestampField = "createdAt" }: RateLimitOptions,
): Promise<void> {
  const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);
  const recent = await count({ where: { ...where, [timestampField]: { gte: windowStart } } });
  if (recent >= max) throw new RateLimitError(withWait(message, windowMinutes * 60_000));
}

/**
 * Best-effort caller IP. Prefers Netlify's own client-IP header (set by the
 * platform, not appended to a caller-supplied value), then the LAST
 * x-forwarded-for entry (added by the nearest proxy; the first can be typed by the caller). "unknown" collapses every unidentifiable caller
 * into one shared bucket, which fails closed (stricter) rather than open.
 */
export function clientIpFrom(h: Headers): string {
  return h.get("x-nf-client-connection-ip")?.trim() || h.get("x-forwarded-for")?.split(",").map((p) => p.trim()).filter(Boolean).pop() || "unknown";
}

// Redis (Upstash) when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are both set; otherwise, and whenever Redis
// does not answer, the database counting below. Redis keeps the counters off Postgres and answers in a few milliseconds.
let redis: Redis | null | undefined;
const limiters = new Map<string, Ratelimit>();

function redisClient(): Redis | null {
  if (redis === undefined) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    redis = url && token ? new Redis({ url, token }) : null;
  }
  return redis;
}

function limiterFor(client: Redis, max: number, windowMinutes: number): Ratelimit {
  const id = `${max}:${windowMinutes}`;
  let limiter = limiters.get(id);
  if (!limiter) {
    limiter = new Ratelimit({ redis: client, limiter: Ratelimit.slidingWindow(max, `${windowMinutes} m`), prefix: `bnp:rl:${id}` });
    limiters.set(id, limiter);
  }
  return limiter;
}

/** Test hook: forget the cached client so a test can change the environment. */
export function resetRateLimitBackend(): void {
  redis = undefined;
  limiters.clear();
}

/**
 * Rate limit for endpoints with no table of their own to count against.
 * Records this attempt FIRST, then counts the window and throws if it went
 * over `max`: counting before inserting lets a burst of parallel requests
 * all read a count below the limit and all pass. Every call is recorded,
 * success or not, since a bot's failed attempts are the point. (Redis does the
 * record and the count in one atomic step, so the same holds there.)
 */
export async function consumeRateLimit(
  prisma: {
    rateLimitEvent: {
      count: (args: { where: Record<string, unknown> }) => Promise<number>;
      create: (args: { data: { key: string } }) => Promise<unknown>;
      deleteMany: (args: { where: Record<string, unknown> }) => Promise<unknown>;
    };
  },
  key: string,
  { windowMinutes, max, message }: Omit<RateLimitOptions, "timestampField">,
): Promise<void> {
  const client = redisClient();
  if (client) {
    try {
      const { success, reset } = await limiterFor(client, max, windowMinutes).limit(key);
      if (!success) throw new RateLimitError(withWait(message, reset ? reset - Date.now() : windowMinutes * 60_000));
      return;
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      // Redis unreachable: count in the database instead of letting everything through or blocking everyone.
      console.error("Rate limit: Redis did not answer, using the database (non-blocking):", err);
    }
  }
  await prisma.rateLimitEvent.create({ data: { key } });
  const recent = await prisma.rateLimitEvent.count({
    where: { key, createdAt: { gte: new Date(Date.now() - windowMinutes * 60 * 1000) } },
  });
  // At most the whole window: by then every try in it has aged out.
  if (recent > max) throw new RateLimitError(withWait(message, windowMinutes * 60_000));
  // ~1% of calls sweep rows past the longest window anyone uses (a day).
  if (Math.random() < 0.01) {
    await prisma.rateLimitEvent
      .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } })
      .catch(() => undefined);
  }
}
