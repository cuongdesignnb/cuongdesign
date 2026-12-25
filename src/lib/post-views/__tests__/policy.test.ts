import assert from "node:assert/strict";
import test from "node:test";
import { clientAddress, ignoredReason, RateLimiter } from "../policy";
import { listDays, parseViewRange, viewDay } from "../range";

const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const headers = (extra: Record<string, string> = {}) => new Headers({ "user-agent": chrome, ...extra });

test("real browsers, including in-app ones, are accepted", () => {
  assert.equal(ignoredReason(headers({ "sec-fetch-site": "same-origin" })), null);
  assert.equal(ignoredReason(headers({ "user-agent": `${chrome} Zalo/1.0` })), null);
  assert.equal(ignoredReason(headers({ "user-agent": `${chrome} Telegram-Android/11.4` })), null);
});

test("crawlers, tools and empty agents are ignored", () => {
  for (const agent of [
    "",
    "curl/8.5.0",
    "python-requests/2.32",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; bingbot/2.0)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2",
    "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/143.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Linux) Chrome/143 Chrome-Lighthouse",
  ]) assert.equal(ignoredReason(new Headers({ "user-agent": agent })), "bot", agent);
});

test("prefetch, prerender and cross-site requests are ignored", () => {
  assert.equal(ignoredReason(headers({ "sec-purpose": "prefetch;prerender" })), "prefetch");
  assert.equal(ignoredReason(headers({ "next-router-prefetch": "1" })), "prefetch");
  assert.equal(ignoredReason(headers({ "sec-fetch-site": "cross-site" })), "cross-site");
});

test("a client cannot choose its address by extending X-Forwarded-For", () => {
  assert.equal(clientAddress(headers({ "x-real-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" })), "9.9.9.9");
  assert.equal(clientAddress(headers({ "x-forwarded-for": "1.1.1.1, 8.8.8.8" })), "8.8.8.8");
});

test("rate limiter blocks above the limit and recovers after the window", () => {
  const limiter = new RateLimiter(2, 1000);
  assert.deepEqual([0, 1, 2].map((now) => limiter.allow("a", now)), [true, true, false]);
  assert.equal(limiter.allow("b", 3), true);
  assert.equal(limiter.allow("a", 1001), true);
});

test("days follow Vietnam time, not UTC", () => {
  assert.equal(viewDay(new Date("2026-12-24T16:59:59Z")), "2026-12-24");
  assert.equal(viewDay(new Date("2026-12-24T17:00:00Z")), "2026-12-25");
  assert.deepEqual(listDays("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
});

test("view ranges are inclusive and survive bad input", () => {
  const today = "2026-12-25";
  assert.deepEqual([parseViewRange({ range: "today" }, today).from, parseViewRange({ range: "7d" }, today).from], [today, "2026-12-19"]);
  const custom = parseViewRange({ range: "custom", from: "2026-12-20", to: "2026-12-01" }, today);
  assert.deepEqual([custom.from, custom.to], ["2026-12-01", "2026-12-20"]);
  assert.equal(parseViewRange({ range: "custom", from: "2026-02-31" }, today).key, "all");
  assert.equal(parseViewRange({ range: "constructor" }, today).key, "all");
});
