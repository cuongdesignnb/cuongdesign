"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { VIEW_RANGE_PRESETS, type ViewRange } from "@/lib/post-views/range";

const fieldClass =
  "rounded-lg border border-white/10 bg-[#0a0822] px-3 py-2 text-xs text-gray-200 [color-scheme:dark] focus:border-pink-500/50 focus:outline-none";

/** Keeps the period in the URL, so the server does the counting and the view can be bookmarked. */
export default function ViewRangeFilter({ range }: { range: ViewRange }) {
  const router = useRouter();
  const pathname = usePathname();
  const [custom, setCustom] = useState(range.key === "custom");
  const [from, setFrom] = useState(range.from ?? "");
  const [to, setTo] = useState(range.to ?? "");

  const go = (query: Record<string, string>) =>
    router.push(`${pathname}?${new URLSearchParams(query)}`, { scroll: false });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-xs text-gray-400">
        Lượt xem trong
        <select
          value={custom ? "custom" : range.key}
          onChange={(event) => {
            const key = event.target.value;
            setCustom(key === "custom");
            if (key !== "custom") go({ range: key });
          }}
          className={`${fieldClass} cursor-pointer`}
        >
          {Object.entries(VIEW_RANGE_PRESETS).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
          <option value="custom">Tuỳ chọn ngày…</option>
        </select>
      </label>
      {custom && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            go({ range: "custom", from, to });
          }}
        >
          <input type="date" aria-label="Từ ngày" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} />
          <span className="text-xs text-gray-500">đến</span>
          <input type="date" aria-label="Đến ngày" value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass} />
          <button
            type="submit"
            disabled={!from && !to}
            className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-gray-200 hover:bg-white/10 disabled:opacity-50"
          >
            Áp dụng
          </button>
        </form>
      )}
    </div>
  );
}
