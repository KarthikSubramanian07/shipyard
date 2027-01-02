import { eq, lt, lte, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { rateLimits } from "@/db/schema";

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: Date;
}

/**
 * Fixed-window rate limiter backed by D1 (KV's free write tier is too small).
 * `key` should namespace the action + subject, e.g. `login:1.2.3.4`.
 *
 * Counting is a single statement so parallel requests cannot all read the same
 * count. A blocked request matches no row and writes nothing.
 */
export async function rateLimit(
  db: DB,
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const now = new Date();
  const expired = lte(rateLimits.resetAt, now);

  const counted = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: new Date(now.getTime() + windowMs) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${expired} then excluded.reset_at else ${rateLimits.resetAt} end`,
      },
      setWhere: or(expired, lt(rateLimits.count, limit)),
    })
    .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt })
    .get();

  if (!counted) {
    const row = await db
      .select({ resetAt: rateLimits.resetAt })
      .from(rateLimits)
      .where(eq(rateLimits.key, key))
      .get();
    return { ok: false, remaining: 0, resetAt: row?.resetAt ?? now };
  }

  // Keys hold IP addresses, so drop finished windows whenever a new one starts.
  if (counted.count === 1) await db.delete(rateLimits).where(expired);

  return { ok: true, remaining: limit - counted.count, resetAt: counted.resetAt };
}
