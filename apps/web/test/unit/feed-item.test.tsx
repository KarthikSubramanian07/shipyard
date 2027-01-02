import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeedItemCard } from "@/components/feed-item";
import type { FeedItem } from "@/lib/services/feed";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/app/actions/social", () => ({ setFlareAction: vi.fn() }));

function logItem(log: Partial<NonNullable<FeedItem["log"]>>): FeedItem {
  return {
    activity: { id: "a1", kind: "review", createdAt: new Date() },
    author: { id: "u1", username: "ada", displayName: "Ada", avatarKey: null },
    work: { id: "w1", slug: "succession-2018", title: "Succession", type: "tv", posterUrl: null },
    log: { id: "l1", likeCount: 0, hasSpoilers: false, spoilerUpTo: null, ...log },
    reaction: null,
    fic: null,
    list: null,
  } as unknown as FeedItem;
}

describe("FeedItemCard spoilers", () => {
  it("covers inline spoilers instead of printing the markers", () => {
    render(
      <FeedItemCard
        item={logItem({ reviewBody: "Great. >!Logan dies!<" })}
        authed={false}
        path="/"
      />,
    );
    expect(screen.getByText("Great.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Spoiler/ })).toHaveTextContent("Logan dies");
    expect(screen.queryByText(/>!/)).toBeNull();
  });

  it("folds away a log tagged as containing spoilers", () => {
    render(
      <FeedItemCard
        item={logItem({ reaction: "RIP Logan", reviewBody: "He dies.", hasSpoilers: true })}
        authed={false}
        path="/"
      />,
    );
    const details = screen.getByText(/contains spoilers/).closest("details");
    expect(details).not.toHaveAttribute("open");
    expect(details).toContainElement(screen.getByText("RIP Logan"));
    expect(details).toContainElement(screen.getByText("He dies."));
  });

  it("says how far a review goes when it is gated by season", () => {
    render(
      <FeedItemCard
        item={logItem({ reviewBody: "What a wedding", spoilerUpTo: 3 })}
        authed
        path="/"
      />,
    );
    const details = screen.getByText(/discusses up to Season 3/).closest("details");
    expect(details).toContainElement(screen.getByText("What a wedding"));
  });
});

describe("FeedItemCard flares", () => {
  it("shows the flare the viewer already threw", () => {
    render(
      <FeedItemCard
        item={logItem({ likeCount: 4 })}
        authed
        flares={new Map([["l1", "peak"]])}
        path="/"
      />,
    );
    expect(screen.getByRole("button", { name: "🔥 4" })).toBeInTheDocument();
  });
});
