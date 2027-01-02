import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createSession, generateSessionToken, validateSessionToken } from "@/lib/auth/session";
import { newId } from "@/lib/id";
import { createUser } from "@/lib/services/users";

const db = drizzle(env.DB, { schema });

describe("validateSessionToken", () => {
  it("resolves the user without their password hash", async () => {
    const id = newId();
    const created = await createUser(db, {
      username: `s${id}`.slice(0, 20),
      email: `${id}@example.test`,
      passwordHash: "scrypt$secret",
    });
    const token = generateSessionToken();
    await createSession(db, token, created.id);

    const { user } = await validateSessionToken(db, token);
    expect(user?.id).toBe(created.id);
    expect(user).not.toHaveProperty("passwordHash");
  });
});
