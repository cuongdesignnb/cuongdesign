import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { VIEW_WINDOW_MINUTES } from "./policy";
import { VIEW_TIME_ZONE } from "./range";

/**
 * Counts one view, at most once per visitor and post in the de-duplication window.
 *
 * Everything happens in a single statement: the visit row's primary key serialises concurrent
 * requests from one visitor, and `views + 1` is applied under the daily row's lock, so parallel
 * visitors never lose an increment. "Post" is only read, so its updatedAt (and SEO dates) stay put.
 */
export async function recordPostView(
  postId: string,
  visitorId: string,
): Promise<{ eligible: boolean; counted: boolean }> {
  const visitorHash = createHash("sha256").update(visitorId).digest("hex");
  const [result] = await prisma.$queryRaw<{ eligible: boolean; counted: boolean }[]>`
    WITH eligible AS (
      SELECT "id" FROM "Post" WHERE "id" = ${postId} AND "status" = 'PUBLISHED'
    ), claimed AS (
      INSERT INTO "PostViewVisit" ("postId", "visitorHash", "countedAt")
      SELECT "id", ${visitorHash}, now() AT TIME ZONE 'UTC' FROM eligible
      ON CONFLICT ("postId", "visitorHash") DO UPDATE SET "countedAt" = EXCLUDED."countedAt"
        WHERE "PostViewVisit"."countedAt"
          <= EXCLUDED."countedAt" - make_interval(mins => ${VIEW_WINDOW_MINUTES}::int)
      RETURNING "postId"
    ), counted AS (
      INSERT INTO "PostViewDaily" ("postId", "date", "views")
      SELECT "postId", (now() AT TIME ZONE ${VIEW_TIME_ZONE})::date, 1 FROM claimed
      ON CONFLICT ("postId", "date") DO UPDATE SET "views" = "PostViewDaily"."views" + 1
      RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM eligible) AS "eligible", EXISTS (SELECT 1 FROM counted) AS "counted"
  `;
  return result;
}

/** De-duplication keys are useless once the window has passed. */
export async function purgeExpiredVisits(): Promise<void> {
  await prisma.postViewVisit.deleteMany({
    where: { countedAt: { lt: new Date(Date.now() - VIEW_WINDOW_MINUTES * 60_000) } },
  });
}
