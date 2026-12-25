import { randomUUID } from "node:crypto";
import { draftMode } from "next/headers";
import { after, NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import {
  clientAddress,
  ignoredReason,
  RateLimiter,
  VIEW_COOKIE,
  VIEW_WINDOW_MINUTES,
} from "@/lib/post-views/policy";
import { purgeExpiredVisits, recordPostView } from "@/lib/post-views/record";
import { getPostViewTotal } from "@/lib/post-views/stats";

const requestLimiter = new RateLimiter(60, 60_000);
// Stops one address from inflating a post by discarding cookies; generous enough for a shared office IP.
const postLimiter = new RateLimiter(20, VIEW_WINDOW_MINUTES * 60_000);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function isAdminOrDraft(request: NextRequest) {
  if ((await draftMode()).isEnabled) return true;
  if (!request.cookies.getAll().some(({ name }) => name.includes("authjs.session-token"))) return false;
  const session = await auth();
  return (session?.user as { role?: string } | undefined)?.role === "ADMIN";
}

// The client sends no body: which post is counted comes from the URL, how much is decided here.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return reply({ counted: false }, 404);

  const ignored = ignoredReason(request.headers);
  if (ignored) return reply({ counted: false, reason: ignored });

  const address = clientAddress(request.headers);
  if (!requestLimiter.allow(address)) return reply({ counted: false, reason: "rate-limit" }, 429);

  try {
    if (await isAdminOrDraft(request)) return reply({ counted: false, reason: "admin" });

    // A view needs a cookie the browser actually kept; without one a refresh could be counted twice.
    const existing = request.cookies.get(VIEW_COOKIE)?.value;
    const visitorId = existing && UUID.test(existing) ? existing : null;

    let response: NextResponse;
    if (!visitorId) {
      response = reply({ counted: false, retry: true });
    } else if (!postLimiter.allow(`${address}|${id}`)) {
      return reply({ counted: false, reason: "rate-limit" }, 429);
    } else {
      const { eligible, counted } = await recordPostView(id, visitorId);
      if (!eligible) return reply({ counted: false }, 404);
      if (counted && Math.random() < 0.05) {
        after(() => purgeExpiredVisits().catch((error) => console.error("[post-views] Purge failed.", error)));
      }
      response = reply({ counted, views: await getPostViewTotal(id) });
    }

    // Rolling lifetime equal to the window: once it expires the id has no further use.
    response.cookies.set(VIEW_COOKIE, visitorId ?? randomUUID(), {
      httpOnly: true,
      sameSite: "lax",
      secure: request.headers.get("x-forwarded-proto") === "https",
      path: "/api/posts",
      maxAge: VIEW_WINDOW_MINUTES * 60,
    });
    return response;
  } catch (error) {
    console.error("[post-views] Could not record a view.", error);
    return reply({ counted: false }, 503);
  }
}
