import { cookies } from "next/headers";

export const SESSION_COOKIE = "shipyard_session";

function isProd(): boolean {
  return process.env.NODE_ENV === "production";
}

/** 400 days, the longest life browsers allow a cookie. */
const COOKIE_MAX_AGE_S = 60 * 60 * 24 * 400;

/**
 * The cookie only carries the token; the session row decides when a login ends.
 * Pages cannot set cookies, so a shorter cookie could not be renewed along with
 * the row and would sign out people who visit every day.
 */
export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd(),
    path: "/",
    maxAge: COOKIE_MAX_AGE_S,
  });
}

export async function deleteSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd(),
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}
