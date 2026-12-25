export const VIEW_WINDOW_MINUTES = 30;
export const VIEW_COOKIE = "cd_view_id";

const BOT_PATTERN =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|okhttp|axios|node-fetch|go-http|java\/|libwww|scrapy|phantom|puppeteer|playwright|selenium|monitor|uptime|gptbot|chatgpt-user|claude|perplexity|bytespider/i;

export type IgnoredReason = "bot" | "prefetch" | "cross-site";

/** Decides, from headers alone, whether a request can be a person reading the page. */
export function ignoredReason(headers: Headers): IgnoredReason | null {
  const userAgent = headers.get("user-agent") || "";
  if (!/mozilla\//i.test(userAgent) || BOT_PATTERN.test(userAgent)) return "bot";

  const purpose = `${headers.get("sec-purpose") || ""} ${headers.get("purpose") || ""}`;
  if (/prefetch|prerender/i.test(purpose) || headers.has("next-router-prefetch")) return "prefetch";

  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return "cross-site";
  return null;
}

/** nginx sets X-Real-IP itself, so it wins over the client-extendable X-Forwarded-For. */
export function clientAddress(headers: Headers): string {
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
    "unknown"
  );
}

/** Fixed-window limiter. State lives in memory only and is dropped when the window ends. */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  private nextSweep = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    if (now >= this.nextSweep) {
      for (const [k, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(k);
      this.nextSweep = now + this.windowMs;
    }
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }
}
