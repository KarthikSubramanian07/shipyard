import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { shelves } from "@/db/schema";
import { newId } from "@/lib/id";
import type { MediaDetail } from "@/lib/media/types";
import { getFeedFlares, getFollowingFeed } from "@/lib/services/feed";
import {
  addChapter,
  createFic,
  getFicsForWork,
  isSubscribed,
  toggleKudos,
  toggleSubscription,
} from "@/lib/services/fics";
import { createReaction } from "@/lib/services/reactions";
import { createList } from "@/lib/services/lists";
import { getReviewsForWork, getUserLogForWork, upsertLog } from "@/lib/services/logs";
import { searchLists, searchUsers, searchWorks } from "@/lib/services/search";
import { addComment, follow, getFlare, setFlare } from "@/lib/services/social";
import { createUser, getProfileStats } from "@/lib/services/users";
import { getWorkAggregate, getWorkBySlug, upsertWork } from "@/lib/services/works";

const db = drizzle(env.DB, { schema });

async function makeUser(name = "fan") {
  const id = newId();
  return createUser(db, {
    username: `${name}${id}`.slice(0, 20),
    email: `${id}@example.test`,
    passwordHash: "scrypt$x",
    displayName: "Test Fan",
  });
}

function detail(overrides: Partial<MediaDetail> = {}): MediaDetail {
  return {
    source: "tmdb",
    externalId: `movie:${newId()}`,
    type: "film",
    title: "Test Work",
    year: 2018,
    posterUrl: null,
    subtitle: "Film",
    synopsis: "A media dynasty at war.",
    metadata: {},
    ...overrides,
  };
}

describe("users & shelves", () => {
  it("creates default shelves for a new user", async () => {
    const user = await makeUser();
    const rows = await db.select().from(shelves).where(eq(shelves.userId, user.id));
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.slug).sort()).toEqual(["favorites", "reading", "want", "watched"]);
  });
});

describe("works", () => {
  it("upserts idempotently on (source, external_id)", async () => {
    const d = detail();
    const a = await upsertWork(db, d);
    const b = await upsertWork(db, d);
    expect(a.id).toBe(b.id);
    expect(await getWorkBySlug(db, a.slug)).toBeTruthy();
  });
});

describe("logs & aggregates", () => {
  it("records ratings and computes the average", async () => {
    const work = await upsertWork(db, detail({ title: "Aggregate Test" }));
    const u1 = await makeUser();
    const u2 = await makeUser();
    await upsertLog(db, { userId: u1.id, workId: work.id, rating: 10 });
    await upsertLog(db, { userId: u2.id, workId: work.id, rating: 8 });
    const agg = await getWorkAggregate(db, work.id);
    expect(agg.ratingCount).toBe(2);
    expect(agg.averageStars).toBe(4.5);
  });

  it("upserting the same user+work updates rather than duplicates", async () => {
    const work = await upsertWork(db, detail());
    const user = await makeUser();
    await upsertLog(db, { userId: user.id, workId: work.id, rating: 6 });
    await upsertLog(db, { userId: user.id, workId: work.id, rating: 10 });
    const agg = await getWorkAggregate(db, work.id);
    expect(agg.ratingCount).toBe(1);
    expect(agg.averageStars).toBe(5);
  });

  it("keeps the watched date when an edit doesn't send one", async () => {
    const work = await upsertWork(db, detail());
    const user = await makeUser();
    const ids = { userId: user.id, workId: work.id };
    const loggedOn = async () => (await getUserLogForWork(db, user.id, work.id))!.loggedOn;

    await upsertLog(db, { ...ids, loggedOn: new Date("2020-01-01") });
    await upsertLog(db, { ...ids, reaction: "Still great" });
    expect(await loggedOn()).toEqual(new Date("2020-01-01"));

    await upsertLog(db, { ...ids, loggedOn: new Date("2021-02-03") });
    expect(await loggedOn()).toEqual(new Date("2021-02-03"));
  });

  it("surfaces reviews with a body", async () => {
    const work = await upsertWork(db, detail());
    const user = await makeUser();
    await upsertLog(db, {
      userId: user.id,
      workId: work.id,
      rating: 9,
      reviewBody: "Devastating.",
    });
    const reviews = await getReviewsForWork(db, work.id);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]!.log.reviewBody).toBe("Devastating.");
  });
});

describe("social graph & feed", () => {
  it("shows a followee's activity in the feed", async () => {
    const author = await makeUser();
    const follower = await makeUser();
    const work = await upsertWork(db, detail({ title: "Feed Work" }));
    await upsertLog(db, { userId: author.id, workId: work.id, rating: 8 });
    await follow(db, follower.id, author.id);

    const feed = await getFollowingFeed(db, follower.id);
    expect(feed.length).toBeGreaterThanOrEqual(1);
    expect(feed.some((f) => f.author.id === author.id && f.activity.kind === "log")).toBe(true);
  });

  it("loads the feed of someone who follows more people than D1 allows bound values", async () => {
    const follower = await makeUser();
    const authors = await Promise.all(Array.from({ length: 120 }, () => makeUser()));
    await db.batch(
      authors.map((a) =>
        db.insert(schema.follows).values({ followerId: follower.id, followingId: a.id }),
      ) as [never],
    );
    const stranger = await makeUser();
    const work = await upsertWork(db, detail());
    const last = authors.at(-1)!;
    for (const u of [follower, last, stranger]) {
      await upsertLog(db, { userId: u.id, workId: work.id, rating: 8 });
    }

    const feed = await getFollowingFeed(db, follower.id);
    expect(feed.map((f) => f.author.id).sort()).toEqual([follower.id, last.id].sort());
  });

  it("sets, changes, and clears flares while keeping the counter in sync", async () => {
    const work = await upsertWork(db, detail());
    const author = await makeUser();
    const reactor = await makeUser();
    const logId = await upsertLog(db, { userId: author.id, workId: work.id, rating: 7 });
    const countOf = async () =>
      (await db.select().from(schema.logs).where(eq(schema.logs.id, logId)).get())!.likeCount;

    // Add a flare -> count 1.
    expect(await setFlare(db, reactor.id, "log", logId, "peak")).toBe("peak");
    expect(await countOf()).toBe(1);
    expect(await getFlare(db, reactor.id, "log", logId)).toBe("peak");

    // Change flare -> count unchanged.
    expect(await setFlare(db, reactor.id, "log", logId, "sob")).toBe("sob");
    expect(await countOf()).toBe(1);

    // Clear flare -> count 0.
    expect(await setFlare(db, reactor.id, "log", logId, null)).toBe(null);
    expect(await countOf()).toBe(0);
  });

  it("finds the viewer's own flares on a feed", async () => {
    const work = await upsertWork(db, detail());
    const viewer = await makeUser();
    const other = await makeUser();
    const logId = await upsertLog(db, { userId: viewer.id, workId: work.id, rating: 7 });
    const reactionId = await createReaction(db, viewer.id, work.id, "Wow");
    await createReaction(db, viewer.id, work.id, "No flare on this one");
    await setFlare(db, viewer.id, "log", logId, "peak");
    await setFlare(db, viewer.id, "reaction", reactionId, "sob");
    await setFlare(db, other.id, "log", logId, "lol");

    const flares = await getFeedFlares(db, viewer.id, await getFollowingFeed(db, viewer.id));
    expect([...flares]).toEqual([
      [logId, "peak"],
      [reactionId, "sob"],
    ]);
  });

  it("adds comments and bumps the count", async () => {
    const work = await upsertWork(db, detail());
    const author = await makeUser();
    const logId = await upsertLog(db, { userId: author.id, workId: work.id, reviewBody: "hi" });
    const commenter = await makeUser();
    await addComment(db, {
      userId: commenter.id,
      entityType: "log",
      entityId: logId,
      body: "Great take",
    });
    const row = await db.select().from(schema.logs).where(eq(schema.logs.id, logId)).get();
    expect(row!.commentCount).toBe(1);
  });

  it("rejects comments on unknown entities and nested replies", async () => {
    const work = await upsertWork(db, detail());
    const author = await makeUser();
    const logId = await upsertLog(db, { userId: author.id, workId: work.id, reviewBody: "hi" });
    const commenter = await makeUser();

    await expect(
      addComment(db, {
        userId: commenter.id,
        entityType: "log",
        entityId: "missing-log",
        body: "Nope",
      }),
    ).rejects.toThrow(/Unknown entity/);

    const rootId = await addComment(db, {
      userId: commenter.id,
      entityType: "log",
      entityId: logId,
      body: "Root",
    });
    const replyId = await addComment(db, {
      userId: commenter.id,
      entityType: "log",
      entityId: logId,
      body: "Reply",
      parentId: rootId,
    });
    await expect(
      addComment(db, {
        userId: commenter.id,
        entityType: "log",
        entityId: logId,
        body: "Too deep",
        parentId: replyId,
      }),
    ).rejects.toThrow(/Invalid parent/);
  });
});

describe("fics", () => {
  it("publishes a fic and toggles kudos", async () => {
    const work = await upsertWork(db, detail({ title: "Fic Work" }));
    const author = await makeUser();
    const reader = await makeUser();
    const { id } = await createFic(db, author.id, work.id, {
      title: "The Ending It Deserved",
      summary: "What if?",
      type: "alternate-ending",
      rating: "general",
      canon: "canon-divergent",
      tone: ["angst", "slow burn"],
      pairing: "A/B",
      body: "Once upon a time ".repeat(50),
    });

    const forWork = await getFicsForWork(db, work.id);
    expect(forWork.some((f) => f.fic.id === id)).toBe(true);

    expect(await toggleKudos(db, reader.id, id)).toBe(true);
    const fic = await db.select().from(schema.fics).where(eq(schema.fics.id, id)).get();
    expect(fic!.kudosCount).toBe(1);
    expect(fic!.chapterCount).toBe(1);
  });

  it("remembers who subscribed", async () => {
    const work = await upsertWork(db, detail());
    const author = await makeUser();
    const reader = await makeUser();
    const { id } = await createFic(db, author.id, work.id, {
      title: "Serial",
      type: "continuation",
      rating: "general",
      canon: "canon",
      tone: [],
      body: "chapter one text",
    });
    expect(await isSubscribed(db, reader.id, id)).toBe(false);
    await toggleSubscription(db, reader.id, id);
    expect(await isSubscribed(db, reader.id, id)).toBe(true);
    expect(await isSubscribed(db, author.id, id)).toBe(false);
  });

  it("only lets the author add chapters (IDOR guard)", async () => {
    const work = await upsertWork(db, detail());
    const author = await makeUser();
    const attacker = await makeUser();
    const { id } = await createFic(db, author.id, work.id, {
      title: "Owned",
      type: "continuation",
      rating: "general",
      canon: "canon",
      tone: [],
      body: "chapter one text",
    });
    await expect(addChapter(db, id, attacker.id, { body: "sneaky chapter" })).rejects.toThrow();
    // The author can.
    await expect(addChapter(db, id, author.id, { body: "real chapter" })).resolves.toBeTruthy();
    const fic = await db.select().from(schema.fics).where(eq(schema.fics.id, id)).get();
    expect(fic!.chapterCount).toBe(2);
  });

  it("counts fics in profile stats", async () => {
    const work = await upsertWork(db, detail());
    const author = await makeUser();
    await createFic(db, author.id, work.id, {
      title: "Stat Fic",
      type: "theory",
      rating: "general",
      canon: "canon",
      tone: [],
      body: "words words words",
    });
    const stats = await getProfileStats(db, author.id);
    expect(stats.fics).toBe(1);
  });
});

describe("full-text search (FTS5)", () => {
  it("finds a work by title token", async () => {
    const unique = `Zephyr${newId().slice(0, 6)}`;
    await upsertWork(db, detail({ title: `${unique} Chronicles` }));
    const hits = await searchWorks(db, unique);
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]!.title).toContain(unique);
  });
});

describe("people and list search", () => {
  it("accepts queries longer than D1's 50-byte LIKE limit", async () => {
    const user = await makeUser();
    await createList(db, user.id, { title: "Comfort watches" });
    for (const query of ["a".repeat(60), "\u6620\u753b".repeat(10)]) {
      expect(await searchUsers(db, query)).toEqual([]);
      expect(await searchLists(db, query)).toEqual([]);
    }
  });

  it("matches any part of a name in any case, and takes % and _ literally", async () => {
    const user = await makeUser("zq_fan");
    const { id } = await createList(db, user.id, { title: "100% Zq Comfort" });
    expect((await searchUsers(db, "Q_FA")).map((u) => u.id)).toEqual([user.id]);
    expect(await searchUsers(db, "z%fan")).toEqual([]);
    expect(await searchUsers(db, "z__fan")).toEqual([]);
    expect((await searchLists(db, "0% zQ")).map((l) => l.id)).toEqual([id]);
  });
});
