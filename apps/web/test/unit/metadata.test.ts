import { afterEach, describe, expect, it, vi } from "vitest";
import { generateMetadata as ficMetadata } from "@/app/fic/[slug]/page";
import { generateMetadata as listMetadata } from "@/app/list/[slug]/page";
import { generateMetadata as profileMetadata } from "@/app/u/[username]/page";
import { generateMetadata as workMetadata } from "@/app/work/[slug]/page";
import { metadata as about } from "@/app/about/page";
import { metadata as discover } from "@/app/discover/page";
import { metadata as home } from "@/app/page";

const author = { username: "ada", displayName: "Ada" };
const work = { id: "w1", slug: "dune-2021", title: "Dune", year: 2021, type: "film" };

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: () => ({}), getDbAsync: async () => ({}) }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => null }));
vi.mock("@/lib/services/works", () => ({
  getWorkBySlug: async () => work,
  getWorkAggregate: async () => ({ averageStars: null, ratingCount: 0 }),
}));
vi.mock("@/lib/services/fics", () => ({
  getFicBySlug: async () => ({ fic: { slug: "sand-1", title: "Sand" }, author, work }),
}));
vi.mock("@/lib/services/lists", () => ({
  getListBySlug: async () => ({ list: { slug: "best-1", title: "Best", itemCount: 2 }, author }),
}));
vi.mock("@/lib/services/users", () => ({ getUserByUsername: async () => author }));

const PAGES = [
  ["/work/dune-2021", () => workMetadata({ params: Promise.resolve({ slug: "dune-2021" }) })],
  ["/fic/sand-1", () => ficMetadata({ params: Promise.resolve({ slug: "sand-1" }) })],
  ["/list/best-1", () => listMetadata({ params: Promise.resolve({ slug: "best-1" }) })],
  ["/u/ada", () => profileMetadata({ params: Promise.resolve({ username: "ADA" }) })],
] as const;

describe("page metadata", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(PAGES)("%s names itself as canonical and has a share image", async (path, load) => {
    vi.stubEnv("NEXT_PUBLIC_OG_URL", "");
    const meta = await load();
    expect(meta.alternates?.canonical).toBe(path);
    expect(meta.openGraph).toMatchObject({ url: path, images: ["/og.png"] });
    expect(meta.twitter).toMatchObject({ title: meta.title, images: ["/og.png"] });
  });

  it("uses the drawn share card when the image worker is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_OG_URL", "https://og.example.test");
    const meta = await workMetadata({ params: Promise.resolve({ slug: "dune-2021" }) });
    expect(String([meta.openGraph?.images].flat()[0])).toMatch(
      /^https:\/\/og\.example\.test\/og\?/,
    );
  });

  it("gives the fixed pages their own canonical address", () => {
    expect(home.alternates?.canonical).toBe("/");
    expect(about.alternates?.canonical).toBe("/about");
    expect(discover.alternates?.canonical).toBe("/discover");
  });
});
