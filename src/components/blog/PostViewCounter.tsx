"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";

const MIN_VISIBLE_MS = 1000;

async function sendView(postId: string): Promise<number | null> {
  const send = async () => {
    const response = await fetch(`/api/posts/${postId}/view`, { method: "POST", keepalive: true });
    return response.ok
      ? ((await response.json()) as { views?: number; retry?: boolean })
      : null;
  };
  // The first call of a new browser only receives the anonymous cookie; the second one is counted.
  const run = async () => {
    const first = await send();
    return first?.retry ? send() : first;
  };
  // Tabs opened together must share that cookie, so they take turns.
  const result = await (navigator.locks ? navigator.locks.request("cd-post-view", run) : run());
  return typeof result?.views === "number" ? result.views : null;
}

/** Shows the server-rendered total and reports a view once the page has really been on screen. */
export default function PostViewCounter({
  postId,
  initialViews,
}: {
  postId: string;
  initialViews: number;
}) {
  const [views, setViews] = useState(initialViews);

  useEffect(() => {
    if (navigator.webdriver) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sent = false;
    let active = true;

    const update = () => {
      clearTimeout(timer);
      if (sent || document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        sent = true;
        // A failed count must never disturb reading: keep the number the server rendered.
        sendView(postId)
          .then((total) => {
            if (active && total !== null) setViews(total);
          })
          .catch(() => undefined);
      }, MIN_VISIBLE_MS);
    };

    // Prerendered pages report "hidden" and fire visibilitychange when they are opened.
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [postId]);

  return (
    <span className="flex items-center gap-1" data-testid="post-views">
      <Eye className="w-4 h-4 text-purple-500" aria-hidden="true" />
      <span>{views.toLocaleString("vi-VN")} lượt xem</span>
    </span>
  );
}
