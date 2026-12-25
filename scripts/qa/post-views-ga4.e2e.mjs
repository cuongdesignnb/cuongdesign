// End-to-end check of article views and GA4 in a real Chrome, as https://cuongdesign.net.
// The domain is mapped to a local build and every analytics hit is captured, never sent.
//
//   DATABASE_URL=<disposable db> APP_ORIGIN=http://127.0.0.1:13998 TLS_KEY=key.pem TLS_CERT=cert.pem \
//   QA_PLAYWRIGHT_MODULE=<path>/playwright/index.mjs QA_OUTPUT_DIR=<dir> node scripts/qa/post-views-ga4.e2e.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

if (!/_test(\?|$)/.test(process.env.DATABASE_URL || "")) throw new Error("A disposable *_test database is required.");
const { chromium } = await import(pathToFileURL(process.env.QA_PLAYWRIGHT_MODULE).href);
const out = path.resolve(process.env.QA_OUTPUT_DIR);
fs.mkdirSync(out, { recursive: true });

const SITE = "https://cuongdesign.net";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const app = new URL(process.env.APP_ORIGIN);
const db = new PrismaClient();

// Same headers as the production nginx vhost.
const proxy = https.createServer(
  { key: fs.readFileSync(process.env.TLS_KEY), cert: fs.readFileSync(process.env.TLS_CERT) },
  (req, res) => {
    const ip = req.headers["x-qa-ip"] || "203.0.113.1";
    const upstream = http.request(
      { host: app.hostname, port: app.port, method: req.method, path: req.url,
        headers: { ...req.headers, "x-real-ip": ip, "x-forwarded-for": ip, "x-forwarded-proto": "https" } },
      (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); },
    );
    upstream.on("error", () => res.destroy());
    req.pipe(upstream);
  },
);
await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
const port = proxy.address().port;

const browser = await chromium.launch({
  channel: "chrome",
  timeout: 20000,
  args: [
    "--disable-blink-features=AutomationControlled",
    // Second safety net after the route handler: analytics hosts do not resolve to Google.
    `--host-resolver-rules=MAP cuongdesign.net:443 127.0.0.1:${port}, MAP *.google-analytics.com 127.0.0.1:9, MAP analytics.google.com 127.0.0.1:9, MAP *.doubleclick.net 127.0.0.1:9`,
  ],
});

let ipSeed = 10;
async function visitor(options = {}) {
  const context = await browser.newContext({
    userAgent: UA, ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: {}, ...options,
  });
  const ip = `198.51.100.${ipSeed++}`;
  await context.route(`${SITE}/**`, (route) => route.continue({ headers: { ...route.request().headers(), "x-qa-ip": ip } }));
  const hits = [];
  await context.route((url) => /\/g\/collect|\/ccm\/collect|doubleclick/.test(url.href), async (route) => {
    const request = route.request();
    const query = new URL(request.url()).searchParams;
    const lines = (request.postData() || "").split("\n").filter(Boolean);
    for (const line of lines.length ? lines : [""]) {
      const all = new URLSearchParams([...query, ...new URLSearchParams(line)]);
      hits.push({ name: all.get("en"), path: new URL(all.get("dl") || SITE).pathname, params: Object.fromEntries(all), raw: request.url() + line });
    }
    await route.fulfill({ status: 204, body: "" });
  });
  const tag = [];
  context.on("request", (request) => { if (request.url().includes("googletagmanager.com")) tag.push(request.url()); });
  return { context, hits, tag, names: (name) => hits.filter((hit) => hit.name === name) };
}

const results = [];
async function check(name, run) {
  try {
    await run();
    results.push({ name, ok: true });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.log(`FAIL ${name}\n     ${error.message.split("\n").slice(0, 6).join("\n     ")}`);
  }
}

const total = async (id) => (await db.postViewDaily.aggregate({ where: { postId: id }, _sum: { views: true } }))._sum.views ?? 0;
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const viewsText = (page) => page.getByTestId("post-views").innerText();

const [largest] = await db.post.groupBy({ by: ["categoryId"], where: { status: "PUBLISHED" }, _count: true, orderBy: { _count: { id: "desc" } }, take: 1 });
const posts = await db.post.findMany({ where: { status: "PUBLISHED", categoryId: largest.categoryId }, orderBy: { publishedAt: "desc" }, take: 6 });
const [postA, postB, postC, postD, postE] = posts;
assert.ok(postE, "the database needs a category with at least five published posts");
await db.postViewDaily.deleteMany();
await db.postViewVisit.deleteMany();
await db.contact.deleteMany({ where: { email: "qa.person@example.test" } });
await db.user.upsert({
  where: { email: "qa-admin@local.test" }, update: {},
  create: { email: "qa-admin@local.test", name: "QA", role: "ADMIN", password: await bcrypt.hash("local-qa-password", 8) },
});
await db.user.upsert({
  where: { email: "qa-customer@local.test" }, update: {},
  create: { email: "qa-customer@local.test", name: "QA customer", role: "CUSTOMER", password: await bcrypt.hash("local-qa-password", 8) },
});
await db.setting.deleteMany({ where: { key: { startsWith: "ga4_" } } });
const url = (post) => `${SITE}/bai-viet/${post.slug}`;

async function viewTests() {
  await check("view: opening a post counts once and the page shows it", async () => {
    const { context } = await visitor();
    const page = await context.newPage();
    await page.goto(url(postA));
    await page.getByText("1 lượt xem").waitFor({ timeout: 8000 });
    assert.equal(await total(postA.id), 1);
    for (let i = 0; i < 5; i++) { await page.reload(); await settle(page, 1600); }
    assert.equal(await total(postA.id), 1, "refreshes must not count");
    await page.goto(`${url(postA)}?utm_source=x&a=1`); await settle(page, 1800);
    assert.equal(await total(postA.id), 1, "query string must not count");
    await db.postViewVisit.updateMany({ where: { postId: postA.id }, data: { countedAt: new Date(Date.now() - 31 * 60000) } });
    await page.reload(); await page.getByText("2 lượt xem").waitFor({ timeout: 8000 });
    await page.screenshot({ path: path.join(out, "post-desktop.png") });
    const cookie = (await context.cookies(`${SITE}/api/posts`)).find((c) => c.name === "cd_view_id");
    assert.ok(cookie.httpOnly && cookie.secure);
    assert.ok(cookie.expires - Date.now() / 1000 <= 1800);
    await context.close();
  });
  await check("view: two tabs opened together in a new browser count once", async () => {
    const { context } = await visitor();
    const [one, two] = [await context.newPage(), await context.newPage()];
    await Promise.all([one.goto(url(postB)), two.goto(url(postB))]);
    await one.bringToFront(); await settle(one); await two.bringToFront(); await settle(two);
    assert.equal(await total(postB.id), 1);
    await context.close();
  });
  await check("view: client-side navigation counts the next post, hovering links does not", async () => {
    const { context } = await visitor();
    const page = await context.newPage();
    await page.goto(url(postC)); await settle(page);
    const before = await db.postViewDaily.count();
    const link = page.locator("section h3").first();
    await link.scrollIntoViewIfNeeded(); await link.hover(); await settle(page, 2000);
    assert.equal(await db.postViewDaily.count(), before, "prefetch must not count");
    await page.evaluate(() => { window.__spa = true; });
    await link.click(); await page.waitForURL((next) => next.href !== url(postC)); await settle(page);
    assert.equal(await page.evaluate(() => window.__spa), true, "expected client-side navigation");
    const next = await db.post.findUnique({ where: { slug: new URL(page.url()).pathname.split("/").pop() } });
    assert.ok((await total(next.id)) >= 1);
    await context.close();
  });
  await check("view: a hidden tab or a quick bounce is not counted", async () => {
    const { context } = await visitor();
    const page = await context.newPage();
    await page.addInitScript(() => Object.defineProperty(document, "visibilityState", { get: () => "hidden" }));
    await page.goto(url(postE)); await settle(page);
    assert.equal(await total(postE.id), 0);
    await context.close();
  });
  await check("view: the API refuses bots, tampering, drafts, unknown posts and cookie-less spam", async () => {
    const draft = await db.post.findFirst({ where: { status: "DRAFT" } });
    const call = (id, headers = {}, body) => fetch(`${app.origin}/api/posts/${id}/view`, {
      method: "POST", body, headers: { "user-agent": UA, "x-real-ip": "192.0.2.1", ...headers },
    });
    const before = await db.postViewDaily.aggregate({ _sum: { views: true } });
    const id = "11111111-1111-4111-8111-111111111111";
    const cookie = `cd_view_id=${id}`;
    assert.equal((await (await call(postE.id, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)", cookie })).json()).reason, "bot");
    assert.equal((await (await call(postE.id, { "sec-purpose": "prefetch", cookie })).json()).reason, "prefetch");
    assert.equal((await call(draft.id, { cookie })).status, 404);
    assert.equal((await call("nope", { cookie })).status, 404);
    for (let i = 0; i < 5; i++) assert.equal((await (await call(postE.id)).json()).counted, false);
    assert.equal((await fetch(`${app.origin}/api/posts/${postE.id}/view`, { headers: { "user-agent": UA } })).status, 405);
    assert.deepEqual(await db.postViewDaily.aggregate({ _sum: { views: true } }), before);
    await call(postE.id, { cookie, "content-type": "application/json" }, JSON.stringify({ views: 9999, count: 9999 }));
    assert.equal(await total(postE.id), 1, "the client cannot choose the amount");
    let limited = 0;
    for (let i = 0; i < 70; i++) if ((await call(postE.id, { "x-real-ip": "192.0.2.2" })).status === 429) limited++;
    assert.ok(limited > 0, "rate limit must trigger");
  });
  await check("view: an API failure leaves the article readable", async () => {
    const { context } = await visitor();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/posts/*/view", (route) => route.fulfill({ status: 503, body: "{}" }));
    await page.goto(url(postD)); await settle(page);
    assert.match(await viewsText(page), /^\d+ lượt xem$/);
    assert.ok(await page.locator("article.article-content").isVisible());
    assert.deepEqual(errors, []);
    await context.close();
  });
  await check("view: SSR output, canonical and JSON-LD are intact and rendering counts nothing", async () => {
    const before = await total(postD.id);
    const html = await (await fetch(`${app.origin}/bai-viet/${postD.slug}`, { headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" } })).text();
    assert.match(html, /lượt xem/);
    assert.ok(html.includes(`rel="canonical" href="${SITE}/bai-viet/${postD.slug}"`));
    assert.match(html, /"@type":"BlogPosting"/);
    assert.ok(!html.includes("googletagmanager"));
    assert.equal(await total(postD.id), before);
    const fresh = await db.post.findUnique({ where: { id: postA.id } });
    assert.equal(fresh.updatedAt.getTime(), postA.updatedAt.getTime());
  });
}

async function gaTests() {
  await check("ga: nothing loads before consent or after refusal", async () => {
    const { context, hits, tag } = await visitor();
    const page = await context.newPage();
    await page.goto(SITE); await settle(page);
    await page.screenshot({ path: path.join(out, "consent-desktop.png") });
    assert.equal(tag.length + hits.length, 0);
    await page.getByRole("button", { name: "Từ chối" }).click();
    await page.reload(); await settle(page);
    assert.equal(tag.length + hits.length, 0);
    assert.equal(await page.getByRole("button", { name: "Đồng ý" }).count(), 0);
    await context.close();
  });
  await check("ga: exactly one page_view per load and per client-side navigation", async () => {
    const { context, hits, names } = await visitor();
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(`${SITE}/dich-vu?utm_source=chatgpt.com&utm_medium=referral`);
    await page.getByRole("button", { name: "Đồng ý" }).click();
    await settle(page, 7000);
    assert.deepEqual(names("page_view").map((hit) => hit.path), ["/dich-vu"]);
    assert.ok(names("page_view")[0].params.dl.includes("utm_source=chatgpt.com"));
    assert.equal(names("page_view")[0].params.tid, "G-EYT41LMH9Y");
    await page.evaluate(() => { window.__spa = true; });
    await page.locator('a[href^="/dich-vu/"]:has(button)').first().click();
    await page.waitForURL(/\/dich-vu\/.+/); await settle(page, 7000);
    assert.equal(await page.evaluate(() => window.__spa), true);
    assert.equal(names("page_view").length, 2, JSON.stringify(names("page_view").map((hit) => hit.path)));
    assert.equal(names("page_view")[1].path, new URL(page.url()).pathname);
    await page.reload(); await settle(page, 7000);
    assert.equal(names("page_view").length, 3);
    // Withdrawing consent stops measurement at once.
    const count = hits.length;
    await page.getByRole("button", { name: "Tuỳ chọn cookie" }).click();
    await page.getByRole("button", { name: "Từ chối" }).click();
    await page.reload(); await settle(page, 4000);
    assert.equal(hits.length, count);
    assert.ok(!(await context.cookies()).some((cookie) => cookie.name.startsWith("_ga")));
    await context.close();
  });
  await check("ga: clicks and leads are sent once, and only a stored form is a lead", async () => {
    const { context, hits, names } = await visitor();
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("cd_analytics_consent", "granted"));
    await page.goto(`${SITE}/lien-he`); await settle(page, 4000);
    // Keep the browser on the page: tel:, mailto: and external links would leave it.
    await page.evaluate(() => document.addEventListener("click", (event) => { if (event.target.closest("a")) event.preventDefault(); }));
    await page.locator('footer a[href^="tel:"]').click();
    await page.locator('footer a[href*="zalo.me"]').click();
    await page.locator('footer a[href^="mailto:"]').click();
    await page.locator('header a[data-ga-event="request_quote"]').first().click();
    const fill = async (subject) => {
      await page.locator('main input[name="name"]').fill("Nguyen Van QA");
      await page.locator('main input[name="email"]').fill("qa.person@example.test");
      await page.locator('main input[name="phone"]').fill("0911222333");
      await page.locator('main input[name="subject"]').fill(subject);
      await page.locator('main textarea[name="message"]').fill("Noi dung bi mat cua khach");
    };
    const submit = page.locator('main form button[type="submit"]');
    await submit.click(); await settle(page, 1000);
    await fill("x"); await submit.click(); // The browser accepts it, the backend answers 400.
    await page.locator("form .text-red-400").waitFor();
    await settle(page, 6000);
    assert.equal(names("generate_lead").length, 0, "a failed form is not a lead");
    await fill("Can bao gia"); await submit.click();
    await page.locator("main .text-green-400").first().waitFor({ timeout: 15000 });
    await settle(page, 7000);
    for (const name of ["click_phone", "click_zalo", "click_contact", "request_quote", "generate_lead"]) {
      assert.equal(names(name).length, 1, `${name}: ${names(name).length}`);
    }
    assert.equal(names("generate_lead")[0].params["ep.form_name"], "contact_page");
    assert.equal(await db.contact.count({ where: { email: "qa.person@example.test" } }), 1);
    const sent = decodeURIComponent(hits.map((hit) => hit.raw).join("\n").replace(/%(?![0-9a-f]{2})/gi, "%25"));
    for (const secret of ["Nguyen Van QA", "Nguyen+Van", "qa.person", "0911222333", "bi mat", "Can bao gia"]) {
      assert.ok(!sent.includes(secret), `GA received ${secret}`);
    }
    fs.writeFileSync(path.join(out, "ga-events.json"), JSON.stringify(hits.map(({ name, path: p, params }) => ({ name, path: p, params: Object.fromEntries(Object.entries(params).filter(([key]) => /^ep/.test(key))) })), null, 2));
    await context.close();
  });
  await check("ga: localhost is never measured", async () => {
    const { context, tag, hits } = await visitor();
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("cd_analytics_consent", "granted"));
    await page.goto(app.origin); await settle(page);
    assert.equal(tag.length + hits.length, 0);
    await context.close();
  });
}

async function adminTests() {
  const { context, tag, hits } = await visitor();
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("cd_analytics_consent", "granted"));
  await page.goto(`${SITE}/login`);
  await page.locator("input[type=email]").fill("qa-admin@local.test");
  await page.locator("input[type=password]").fill("local-qa-password");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(`${SITE}/admin`); await settle(page, 1500);
  await check("admin: neither the back office nor an admin's own visits are measured", async () => {
    tag.length = 0; hits.length = 0;
    const before = await total(postD.id);
    await page.goto(url(postD)); await settle(page, 4000);
    assert.equal(await total(postD.id), before);
    assert.equal(tag.length + hits.length, 0);
  });
  await check("admin: posts list shows, sorts and filters views", async () => {
    // Fixture days in the disposable database only.
    const day = (offset) => new Date(new Date(new Date().toISOString().slice(0, 10)).getTime() - offset * 864e5);
    await db.postViewDaily.deleteMany();
    await db.postViewDaily.createMany({ data: posts.flatMap((post, p) => Array.from({ length: 60 }, (_, d) => ({ postId: post.id, date: day(d + 1), views: ((d * 7 + p * 5) % 23) + p }))) });
    await page.goto(`${SITE}/admin/blog/posts`);
    const column = async () => (await page.locator("tbody tr td:nth-child(5) > div:first-child").allInnerTexts()).map((text) => Number(text.replace(/\D/g, "")));
    const sort = page.getByRole("button", { name: "Lượt xem" });
    await sort.click();
    const down = await column();
    assert.deepEqual(down, [...down].sort((a, b) => b - a)); assert.ok(down[0] > 0);
    await sort.click();
    const up = await column();
    assert.deepEqual(up, [...up].sort((a, b) => a - b));
    await sort.click();
    await page.locator("select").first().selectOption("7d");
    await page.waitForURL(/range=7d/); await page.getByText(/^Tổng [\d.]+$/).first().waitFor();
    assert.ok((await column())[0] < down[0]);
    await page.screenshot({ path: path.join(out, "admin-posts.png") });
    await page.goto(`${SITE}/admin/blog/posts?range=custom&from=2000-01-01&to=2000-01-02`);
    assert.equal(Math.max(...(await column())), 0);
  });
  await check("admin: dashboard totals match the database", async () => {
    await page.goto(`${SITE}/admin/blog/stats`);
    const all = (await db.postViewDaily.aggregate({ _sum: { views: true } }))._sum.views;
    await page.getByText(all.toLocaleString("vi-VN"), { exact: true }).first().waitFor();
    assert.equal(await page.locator('[role="img"][aria-label*="lượt xem"]').count(), 30);
    await page.locator('[role="img"][aria-label*="lượt xem"]').nth(12).hover();
    await page.screenshot({ path: path.join(out, "admin-stats.png"), fullPage: true });
    await page.goto(`${SITE}/admin/blog/stats?days=90`);
    assert.equal(await page.locator('[role="img"][aria-label*="lượt xem"]').count(), 90);
    await page.screenshot({ path: path.join(out, "admin-stats-90.png") });
  });
  await context.close();
  await check("mobile: the counter sits next to the date without overflow", async () => {
    const mobile = await visitor({ viewport: { width: 390, height: 844 }, isMobile: true });
    const phone = await mobile.context.newPage();
    await phone.goto(url(postA)); await settle(phone, 1500);
    assert.ok(await phone.getByTestId("post-views").isVisible());
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await phone.screenshot({ path: path.join(out, "post-mobile.png") });
    await mobile.context.close();
  });
}

async function signIn(page, email) {
  await page.goto(`${SITE}/login`);
  await page.locator("input[type=email]").fill(email);
  await page.locator("input[type=password]").fill("local-qa-password");
  await page.locator("form button[type=submit]").click();
  // A customer is sent back to the sign-in page, so look at the session and not at the address.
  for (let i = 0; i < 40; i++) {
    const session = await page.evaluate(() => fetch("/api/auth/session").then((reply) => reply.json())).catch(() => null);
    if (session?.user?.email === email) return;
    await settle(page, 250);
  }
  throw new Error(`${email} could not sign in`);
}

async function settingsTests() {
  const OLD = "G-EYT41LMH9Y", NEW = "G-QATEST0001";
  const stored = async () => Object.fromEntries((await db.setting.findMany({ where: { key: { startsWith: "ga4_" } } })).map(({ key, value }) => [key, value]));
  const pageViews = (who, tid) => who.names("page_view").filter((hit) => hit.params.tid === tid).length;
  // The second property does not exist at Google, so its tag is the real script under the new id.
  const tagScript = (await (await fetch(`https://www.googletagmanager.com/gtag/js?id=${OLD}`)).text()).replaceAll(OLD.slice(2), NEW.slice(2));
  const guest = async (target) => {
    const who = await visitor();
    await who.context.route((next) => next.hostname === "www.googletagmanager.com" && next.search.includes(NEW), (route) => route.fulfill({ contentType: "application/javascript", body: tagScript }));
    who.page = await who.context.newPage();
    await who.page.goto(target);
    return who;
  };
  const accept = (who) => who.page.getByRole("button", { name: "Đồng ý" }).click();
  // What the browser does when the visitor comes back to the tab.
  const refocus = async (who) => { await who.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await settle(who.page, 1500); };
  const openService = async (who) => {
    await who.page.goto(`${SITE}/dich-vu`); await settle(who.page, 7000);
  };
  const clickAround = async (who) => {
    await who.page.locator('a[href^="/dich-vu/"]:has(button)').first().click();
    await who.page.waitForURL(/\/dich-vu\/.+/); await settle(who.page, 7000);
  };

  const admin = await visitor();
  const form = await admin.context.newPage();
  let action;
  form.on("request", (request) => { if (request.method() === "POST" && request.headers()["next-action"] && request.postData()?.includes("ga4_enabled")) action = request; });
  await signIn(form, "qa-admin@local.test");
  await form.goto(`${SITE}/admin/settings`);
  const toggle = form.getByRole("switch", { name: "Google Analytics 4" });
  const id = form.getByLabel("Measurement ID");
  const save = async () => {
    await form.getByRole("button", { name: "Lưu tất cả Cài đặt" }).click();
    await form.getByText("Đã lưu cấu hình thành công!").waitFor();
  };

  await check("settings: GA4 starts on with the current id and a malformed id is not saved", async () => {
    assert.equal(await toggle.getAttribute("aria-checked"), "true");
    assert.equal(await id.inputValue(), OLD);
    await toggle.scrollIntoViewIfNeeded();
    await form.screenshot({ path: path.join(out, "admin-ga4.png") });
    for (const bad of ["", "UA-123456-1", "G-123", "G-EYT41LMH9YZ"]) {
      await id.fill(bad);
      await form.getByRole("button", { name: "Lưu tất cả Cài đặt" }).click();
      await form.getByText("Có lỗi phát sinh khi lưu cấu hình.").waitFor();
      assert.equal(await id.getAttribute("aria-invalid"), "true");
    }
    await form.screenshot({ path: path.join(out, "admin-ga4-invalid.png") });
    assert.deepEqual(await stored(), {});
    assert.equal(action, undefined, "a malformed id must not reach the server");
  });

  const open = await guest(`${SITE}/dich-vu`);
  await accept(open); await settle(open.page, 7000);
  await check("settings: a new id applies at once and the old property gets nothing more", async () => {
    assert.equal(pageViews(open, OLD), 1);
    await id.fill(NEW.toLowerCase()); await save();
    assert.deepEqual(await stored(), { ga4_enabled: "true", ga4_measurement_id: NEW });
    const before = open.hits.length;
    await refocus(open); await clickAround(open);
    assert.equal(open.hits.length, before, "an open tab must stop reporting to the old property");
    const next = await guest(`${SITE}/dich-vu`);
    await accept(next); await settle(next.page, 7000);
    assert.equal(pageViews(next, NEW), 1);
    await clickAround(next);
    assert.equal(pageViews(next, NEW), 2, "one page_view per client-side navigation");
    await openService(open);
    assert.equal(pageViews(open, NEW), 1, "the old tab moves over on its next full load");
    for (const who of [next, open]) assert.equal(who.hits.slice(who === open ? before : 0).filter((hit) => hit.params.tid !== NEW).length, 0);
    await next.context.close();
  });
  await check("settings: switching GA4 off stops every tab while article views keep counting", async () => {
    await toggle.click(); await save();
    assert.equal((await stored()).ga4_enabled, "false");
    const before = open.hits.length;
    await refocus(open); await clickAround(open); await openService(open);
    assert.equal(open.hits.length, before);
    const views = await total(postC.id);
    const next = await guest(url(postC)); await settle(next.page, 4000);
    assert.equal(await next.page.getByRole("button", { name: "Đồng ý" }).count(), 0, "nothing to ask consent for");
    assert.equal(next.tag.length + next.hits.length, 0);
    assert.equal(await total(postC.id), views + 1);
    await next.context.close();
  });
  await check("settings: only an administrator can change GA4, and the server validates too", async () => {
    const customer = await visitor();
    const page = await customer.context.newPage();
    await signIn(page, "qa-customer@local.test");
    await page.goto(`${SITE}/admin/settings`);
    assert.equal(await page.getByRole("switch").count(), 0);
    const jar = async (context) => (await context.cookies(SITE)).map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");
    const { "next-action": actionId, "content-type": type } = action.headers();
    const replay = async (cookie, target, change) => {
      const body = action.postData().replace(/"ga4_enabled":"\w+"/, '"ga4_enabled":"true"').replace(/"ga4_measurement_id":"[^"]*"/, `"ga4_measurement_id":"${change}"`);
      const reply = await fetch(`${app.origin}${target}`, { method: "POST", redirect: "manual", body, headers: { "next-action": actionId, "content-type": type, accept: "text/x-component", "user-agent": UA, cookie, origin: SITE, "x-forwarded-host": "cuongdesign.net", "x-forwarded-proto": "https", host: "cuongdesign.net" } });
      return reply.text();
    };
    const before = await stored();
    for (const cookie of ["", await jar(customer.context)]) {
      for (const target of ["/admin/settings", "/"]) {
        const reply = await replay(cookie, target, "G-HACKED0001");
        assert.ok(!reply.includes('"success":true'), `${target}: ${reply.slice(0, 200)}`);
        assert.deepEqual(await stored(), before);
      }
    }
    const adminJar = await jar(admin.context);
    assert.match(await replay(adminJar, "/admin/settings", "bad"), /Measurement ID/);
    assert.deepEqual(await stored(), before);
    // Control: the same request does work for an administrator, so the refusals above are real.
    assert.match(await replay(adminJar, "/admin/settings", "G-CONTROL001"), /"success":true/);
    assert.equal((await stored()).ga4_measurement_id, "G-CONTROL001");
    await customer.context.close();
  });
  await check("settings: switching GA4 back on measures again", async () => {
    await form.reload();
    if ((await toggle.getAttribute("aria-checked")) === "false") await toggle.click();
    await id.fill(OLD); await save();
    assert.deepEqual(await stored(), { ga4_enabled: "true", ga4_measurement_id: OLD });
    const next = await guest(`${SITE}/dich-vu`);
    await accept(next); await settle(next.page, 7000);
    assert.equal(pageViews(next, OLD), 1);
    assert.equal(admin.hits.length + admin.tag.length, 0);
    await next.context.close();
  });
  await Promise.all([open.context.close(), admin.context.close()]);
}

try {
  if (!process.env.QA_ONLY_SETTINGS) {
    await Promise.all([viewTests(), gaTests()]);
    await adminTests();
  }
  await settingsTests();
} finally {
  await browser.close();
  proxy.close(); proxy.closeAllConnections();
  await db.$disconnect();
}
const failed = results.filter(({ ok }) => !ok);
console.log(`${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
