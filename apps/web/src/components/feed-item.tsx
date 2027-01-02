import Link from "next/link";
import type { FlareKey } from "@/db/schema";
import type { FeedItem as FeedRow } from "@/lib/services/feed";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Poster } from "@/components/ui/poster";
import { Stars } from "@/components/ui/star-rating";
import { FlareButton } from "@/components/interactions/flare-button";
import { SpoilerText } from "@/components/spoiler-text";
import { formatProgress } from "@/lib/progress";
import { ratingToStars } from "@/lib/rating";
import { relativeTime } from "@/lib/utils";

const VERB: Record<string, string> = {
  log: "logged",
  review: "reviewed",
  reaction: "reacted to",
  fic: "published a fic for",
  list: "made a list",
};

/** The one-liner and review of a log, folded away when its author marked it as a spoiler. */
function LogText({ log, work }: { log: NonNullable<FeedRow["log"]>; work: FeedRow["work"] }) {
  if (!log.reaction && !log.reviewBody) return null;
  const text = (
    <>
      {log.reaction ? (
        <p className="text-foreground/90 text-sm">
          <SpoilerText text={log.reaction} />
        </p>
      ) : null}
      {log.reviewBody ? (
        <p className="text-muted-foreground line-clamp-3 text-sm">
          <SpoilerText text={log.reviewBody} />
        </p>
      ) : null}
    </>
  );
  if (!log.hasSpoilers && log.spoilerUpTo == null) return text;

  const reach = work && log.spoilerUpTo != null ? formatProgress(work.type, log.spoilerUpTo) : "";
  return (
    <details className="border-flare/50 bg-flare-soft/30 rounded-lg border border-dashed p-3">
      <summary className="text-flare cursor-pointer text-sm font-medium">
        {reach ? `Hidden: discusses up to ${reach}` : "Hidden: contains spoilers"}. Reveal anyway
      </summary>
      <div className="mt-2 space-y-1.5">{text}</div>
    </details>
  );
}

export function FeedItemCard({
  item,
  authed,
  flares,
  path,
}: {
  item: FeedRow;
  authed: boolean;
  /** The viewer's own flares, by log or reaction id. */
  flares?: Map<string, FlareKey>;
  /** The page showing the card, refreshed when a flare changes. */
  path: string;
}) {
  const { activity, author, work, log, reaction, fic, list } = item;

  return (
    <article className="border-border flex gap-3 border-b py-5 last:border-0">
      <Avatar user={author} size="md" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-muted-foreground text-sm">
          <Link
            href={`/u/${author.username}`}
            className="text-foreground font-medium hover:underline"
          >
            {author.displayName}
          </Link>{" "}
          {VERB[activity.kind] ?? "shared"}{" "}
          {work ? (
            <Link
              href={`/work/${work.slug}`}
              className="text-foreground font-medium hover:underline"
            >
              {work.title}
            </Link>
          ) : list ? (
            <Link
              href={`/list/${list.slug}`}
              className="text-foreground font-medium hover:underline"
            >
              {list.title}
            </Link>
          ) : null}
          <span className="ml-1 text-xs">· {relativeTime(activity.createdAt)}</span>
        </p>

        {(activity.kind === "log" || activity.kind === "review") && log ? (
          <div className="flex gap-3">
            {work ? (
              <Link href={`/work/${work.slug}`} className="w-14 shrink-0">
                <Poster title={work.title} posterUrl={work.posterUrl} type={work.type} />
              </Link>
            ) : null}
            <div className="space-y-1.5">
              {log.rating != null ? <Stars stars={ratingToStars(log.rating)} size={14} /> : null}
              <LogText log={log} work={work} />
              <FlareButton
                entityType="log"
                entityId={log.id}
                initialFlare={flares?.get(log.id)}
                initialCount={log.likeCount}
                authed={authed}
                path={path}
              />
            </div>
          </div>
        ) : null}

        {activity.kind === "reaction" && reaction ? (
          <div className="space-y-1.5">
            <p className="text-foreground/90 text-sm">
              <SpoilerText text={reaction.body} />
            </p>
            <FlareButton
              entityType="reaction"
              entityId={reaction.id}
              initialFlare={flares?.get(reaction.id)}
              initialCount={reaction.likeCount}
              authed={authed}
              path={path}
            />
          </div>
        ) : null}

        {activity.kind === "fic" && fic ? (
          <Link
            href={`/fic/${fic.slug}`}
            className="border-border bg-card block rounded-lg border p-3 hover:shadow-sm"
          >
            <p className="font-display font-semibold">{fic.title}</p>
            {fic.summary ? (
              <p className="text-muted-foreground line-clamp-2 text-sm">{fic.summary}</p>
            ) : null}
            <div className="mt-2 flex gap-2">
              <Badge variant="flare">{fic.type}</Badge>
              <Badge variant="verdigris">{fic.kudosCount} kudos</Badge>
            </div>
          </Link>
        ) : null}
      </div>
    </article>
  );
}
