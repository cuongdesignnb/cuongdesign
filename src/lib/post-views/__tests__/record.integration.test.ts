import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { prisma } from "@/lib/db";
import { purgeExpiredVisits, recordPostView } from "../record";
import { getPostViewTotal, getViewDashboard } from "../stats";

// Run against a disposable database only:
//   DATABASE_URL=$POST_VIEWS_TEST_DATABASE_URL npm run analytics:test
const enabled =
  Boolean(process.env.POST_VIEWS_TEST_DATABASE_URL) &&
  process.env.POST_VIEWS_TEST_DATABASE_URL === process.env.DATABASE_URL;

test("recording views in PostgreSQL", { skip: !enabled }, async (t) => {
  const created: string[] = [];
  const createPost = async (status: "PUBLISHED" | "DRAFT") => {
    const post = await prisma.post.create({
      data: { title: "View test", slug: `view-test-${randomUUID()}`, content: "x", status },
    });
    created.push(post.id);
    return post;
  };
  t.after(async () => {
    await prisma.post.deleteMany({ where: { id: { in: created } } });
    await prisma.$disconnect();
  });

  await t.test("parallel visitors never lose a view", async () => {
    const post = await createPost("PUBLISHED");
    await Promise.all(Array.from({ length: 200 }, () => recordPostView(post.id, randomUUID())));
    assert.equal(await getPostViewTotal(post.id), 200);
    const after = await prisma.post.findUniqueOrThrow({ where: { id: post.id } });
    assert.equal(after.updatedAt.getTime(), post.updatedAt.getTime(), "SEO modified date must not move");
  });

  await t.test("one visitor counts once per window, also when requests race", async () => {
    const post = await createPost("PUBLISHED");
    const visitor = randomUUID();
    const results = await Promise.all(Array.from({ length: 50 }, () => recordPostView(post.id, visitor)));
    assert.equal(results.filter(({ counted }) => counted).length, 1);

    const shift = (minutes: number) =>
      prisma.postViewVisit.updateMany({
        where: { postId: post.id },
        data: { countedAt: new Date(Date.now() - minutes * 60_000) },
      });
    await shift(29);
    assert.equal((await recordPostView(post.id, visitor)).counted, false);
    await shift(31);
    assert.equal((await recordPostView(post.id, visitor)).counted, true);
    assert.equal(await getPostViewTotal(post.id), 2);

    await shift(31);
    await purgeExpiredVisits();
    assert.equal(await prisma.postViewVisit.count({ where: { postId: post.id } }), 0);
    assert.equal(await getPostViewTotal(post.id), 2, "purging keys keeps the history");
  });

  await t.test("drafts and unknown posts are never counted", async () => {
    const draft = await createPost("DRAFT");
    for (const id of [draft.id, "doesnotexist"]) {
      assert.deepEqual(await recordPostView(id, randomUUID()), { eligible: false, counted: false });
    }
  });

  await t.test("history stays on its own day and survives a slug change", async () => {
    const post = await createPost("PUBLISHED");
    await prisma.postViewDaily.createMany({
      data: [
        { postId: post.id, date: new Date("2001-01-01"), views: 5 },
        { postId: post.id, date: new Date("2001-01-07"), views: 7 },
        { postId: post.id, date: new Date("2001-01-08"), views: 9 },
      ],
    });
    await prisma.post.update({ where: { id: post.id }, data: { slug: `renamed-${randomUUID()}` } });
    assert.equal(await getPostViewTotal(post.id), 21);

    const stats = await getViewDashboard(7, "2001-01-08");
    assert.deepEqual([stats.today, stats.last7, stats.last30], [9, 16, 21]);
    assert.deepEqual(stats.daily.map(({ views }) => views), [0, 0, 0, 0, 0, 7, 9]);
    assert.deepEqual(stats.top.map(({ id, views, total }) => [id, views, total]), [[post.id, 16, 21]]);
  });
});
