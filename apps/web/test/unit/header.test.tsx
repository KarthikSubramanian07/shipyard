import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { SiteHeader } from "@/components/layout/header";
import { UserMenu } from "@/components/layout/user-menu";

vi.mock("@/db", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/services/notifications", () => ({ unreadCount: async () => 0 }));
vi.mock("@/app/actions/auth", () => ({ logout: async () => {} }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => ({
    id: "u1",
    username: "ada",
    displayName: "Ada",
    avatarKey: null,
    email: "ada@example.test",
    passwordHash: "scrypt$secret",
    googleId: "g1",
  }),
}));

function findElement(node: ReactNode, type: unknown): ReactElement | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElement(child, type);
      if (hit) return hit;
    }
    return null;
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) return null;
  return node.type === type ? node : findElement(node.props.children, type);
}

describe("SiteHeader", () => {
  it("hands the client menu only the public fields, since its props are in the page HTML", async () => {
    const menu = findElement(await SiteHeader(), UserMenu);
    expect(menu?.props).toEqual({
      user: { username: "ada", displayName: "Ada", avatarKey: null },
    });
  });
});
