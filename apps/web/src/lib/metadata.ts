import type { Metadata } from "next";
import { SITE } from "@/lib/site";

/**
 * Metadata for one shareable page. Next replaces the layout's `openGraph` and
 * `twitter` as a whole rather than merging them, so both are complete here.
 */
export function pageMetadata({
  title,
  description,
  path,
  image = SITE.ogImage,
}: {
  title: string;
  description: string;
  /** The page's own address; query strings and other spellings point here. */
  path: string;
  image?: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE.name,
      type: "website",
      locale: "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
