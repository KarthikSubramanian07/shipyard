/**
 * Enumerated value sets, kept as const tuples for typed columns. Separate from
 * the schema so browser code can use them without loading Drizzle.
 */

export const WORK_SOURCES = ["tmdb", "openlibrary", "googlebooks"] as const;
export const WORK_TYPES = ["film", "tv", "book"] as const;
export const FIC_TYPES = [
  "alternate-ending",
  "missing-scene",
  "continuation",
  "crossover",
  "rewrite",
  "theory",
  "commentary",
] as const;
export const FIC_RATINGS = ["general", "teen", "mature"] as const;
export const FIC_CANON = ["canon", "canon-divergent", "au", "crack"] as const;
export const FIC_TAG_KINDS = ["tone", "pairing", "freeform"] as const;
export const ENTITY_TYPES = ["log", "fic", "list", "reaction", "comment"] as const;
// Flares: expressive fandom reactions (one per user per entity, changeable).
export const FLARE_KEYS = ["heart", "peak", "sob", "mind", "more", "lol"] as const;
export type FlareKey = (typeof FLARE_KEYS)[number];
// The Stack: triage buckets for the pairwise rating system.
export const STACK_BUCKETS = ["loved", "fine", "nope"] as const;
export const SHELF_SLUGS = ["watched", "reading", "want", "favorites"] as const;
export const NOTIFICATION_TYPES = ["follow", "like", "comment", "kudos", "chapter"] as const;
export const ACTIVITY_KINDS = ["log", "review", "fic", "list", "reaction"] as const;

export type WorkSource = (typeof WORK_SOURCES)[number];
export type WorkType = (typeof WORK_TYPES)[number];
export type EntityType = (typeof ENTITY_TYPES)[number];
