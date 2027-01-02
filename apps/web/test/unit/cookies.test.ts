import { describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE, setSessionCookie } from "@/lib/auth/cookies";

const { set } = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));

describe("setSessionCookie", () => {
  it("outlives the 30-day session, which is renewed in the database only", async () => {
    await setSessionCookie("token");
    const [name, value, options] = set.mock.calls[0]!;
    expect([name, value]).toEqual([SESSION_COOKIE, "token"]);
    expect(options.maxAge).toBe(400 * 24 * 60 * 60);
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });
});
