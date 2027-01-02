import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";

const db = drizzle(env.DB, { schema });
const WINDOW = 60_000;

function expire(key: string) {
  return db
    .update(schema.rateLimits)
    .set({ resetAt: new Date(Date.now() - 1000) })
    .where(eq(schema.rateLimits.key, key));
}

describe("rateLimit", () => {
  it("allows only the limit when requests arrive in parallel", async () => {
    const results = await Promise.all(
      Array.from({ length: 50 }, () => rateLimit(db, "parallel", 10, WINDOW)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(10);
  });

  it("counts down, blocks until the window ends, then starts over", async () => {
    expect(await rateLimit(db, "window", 2, WINDOW)).toMatchObject({ ok: true, remaining: 1 });
    expect(await rateLimit(db, "window", 2, WINDOW)).toMatchObject({ ok: true, remaining: 0 });
    const blocked = await rateLimit(db, "window", 2, WINDOW);
    expect(blocked).toMatchObject({ ok: false, remaining: 0 });
    expect(blocked.resetAt.getTime()).toBeGreaterThan(Date.now());

    await expire("window");
    expect(await rateLimit(db, "window", 2, WINDOW)).toMatchObject({ ok: true, remaining: 1 });
  });

  it("deletes finished windows when a new one starts", async () => {
    await rateLimit(db, "login:203.0.113.7", 2, WINDOW);
    await expire("login:203.0.113.7");
    await rateLimit(db, "login:203.0.113.8", 2, WINDOW);
    const keys = (await db.select().from(schema.rateLimits)).map((r) => r.key);
    expect(keys).toContain("login:203.0.113.8");
    expect(keys).not.toContain("login:203.0.113.7");
  });
});
