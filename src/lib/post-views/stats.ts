import { prisma } from "@/lib/db";
import { addDays, dayToDate, listDays, viewDay, type ViewRange } from "./range";

function dateFilter({ from, to }: Pick<ViewRange, "from" | "to">) {
  if (!from && !to) return {};
  return {
    date: { ...(from && { gte: dayToDate(from) }), ...(to && { lte: dayToDate(to) }) },
  };
}

export async function getPostViewTotal(postId: string): Promise<number> {
  const result = await prisma.postViewDaily.aggregate({ where: { postId }, _sum: { views: true } });
  return result._sum.views ?? 0;
}

/** Null when the statistics are unavailable, so the article still renders. */
export async function getPostViewTotalSafe(postId: string): Promise<number | null> {
  try {
    return await getPostViewTotal(postId);
  } catch (error) {
    console.error("[post-views] Could not read the view total.", error);
    return null;
  }
}

export async function getViewsByPost(
  range: Pick<ViewRange, "from" | "to">,
): Promise<Record<string, number>> {
  const rows = await prisma.postViewDaily.groupBy({
    by: ["postId"],
    where: dateFilter(range),
    _sum: { views: true },
  });
  return Object.fromEntries(rows.map((row) => [row.postId, row._sum.views ?? 0]));
}

async function sumSince(from: string, to: string): Promise<number> {
  const result = await prisma.postViewDaily.aggregate({
    where: dateFilter({ from, to }),
    _sum: { views: true },
  });
  return result._sum.views ?? 0;
}

export async function getViewDashboard(days: number, today = viewDay()) {
  const from = addDays(today, 1 - days);
  const where = dateFilter({ from, to: today });
  const [all, todayViews, last7, last30, daily, top] = await Promise.all([
    prisma.postViewDaily.aggregate({ _sum: { views: true }, _min: { date: true } }),
    sumSince(today, today),
    sumSince(addDays(today, -6), today),
    sumSince(addDays(today, -29), today),
    prisma.postViewDaily.groupBy({ by: ["date"], where, _sum: { views: true } }),
    prisma.postViewDaily.groupBy({
      by: ["postId"],
      where,
      _sum: { views: true },
      orderBy: [{ _sum: { views: "desc" } }, { postId: "asc" }],
      take: 10,
    }),
  ]);

  const byDay = new Map(daily.map((row) => [row.date.toISOString().slice(0, 10), row._sum.views ?? 0]));
  const ids = top.map((row) => row.postId);
  const [posts, totals] = await Promise.all([
    prisma.post.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, slug: true } }),
    prisma.postViewDaily.groupBy({
      by: ["postId"],
      where: { postId: { in: ids } },
      _sum: { views: true },
    }),
  ]);
  const postById = new Map(posts.map((post) => [post.id, post]));
  const totalById = new Map(totals.map((row) => [row.postId, row._sum.views ?? 0]));

  return {
    total: all._sum.views ?? 0,
    firstDay: all._min.date?.toISOString().slice(0, 10) ?? null,
    today: todayViews,
    last7,
    last30,
    daily: listDays(from, today).map((day) => ({ day, views: byDay.get(day) ?? 0 })),
    top: top.flatMap((row) => {
      const post = postById.get(row.postId);
      return post
        ? [{ ...post, views: row._sum.views ?? 0, total: totalById.get(row.postId) ?? 0 }]
        : [];
    }),
  };
}
