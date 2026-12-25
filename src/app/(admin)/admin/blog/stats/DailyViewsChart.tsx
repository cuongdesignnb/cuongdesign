"use client";

import { useState } from "react";
import { formatDay } from "@/lib/post-views/range";

interface DayViews {
  day: string;
  views: number;
}

function axisMax(value: number) {
  if (value <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  const nice = [1, 2, 4, 5, 10].find((factor) => factor * step >= value) ?? 10;
  return Math.ceil((nice * step) / 4) * 4;
}

export default function DailyViewsChart({ daily }: { daily: DayViews[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = axisMax(Math.max(...daily.map(({ views }) => views)));
  const ticks = [4, 3, 2, 1, 0].map((n) => (max / 4) * n);
  const labelEvery = Math.ceil(daily.length / 6);
  const current = active === null ? null : daily[active];

  return (
    <div>
      <div className="flex gap-3">
        <div className="flex h-52 flex-col justify-between text-right text-[10px] leading-none text-gray-500" aria-hidden="true">
          {ticks.map((tick) => <span key={tick}>{tick.toLocaleString("vi-VN")}</span>)}
        </div>
        <div className="relative my-[5px] h-[198px] grow">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {ticks.map((tick) => <span key={tick} className="h-px w-full bg-white/10" />)}
          </div>
          <div className="absolute inset-0 flex" onPointerLeave={() => setActive(null)}>
            {daily.map(({ day, views }, index) => (
              <div
                key={day}
                tabIndex={0}
                role="img"
                aria-label={`${formatDay(day)}: ${views.toLocaleString("vi-VN")} lượt xem`}
                onPointerEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className="group flex h-full min-w-0 flex-1 items-end justify-center px-px focus:outline-none"
              >
                <span
                  className="block w-full max-w-6 rounded-t bg-pink-500 group-hover:bg-pink-400 group-focus-visible:bg-pink-300"
                  style={{ height: `${(views / max) * 100}%` }}
                />
              </div>
            ))}
          </div>
          {current && active !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border border-white/10 bg-[#15112f] px-3 py-2 text-xs shadow-xl"
              style={{
                left: `${((active + 0.5) / daily.length) * 100}%`,
                transform: `translateX(${active < daily.length / 2 ? "8px" : "calc(-100% - 8px)"})`,
              }}
            >
              <strong className="block text-white">{current.views.toLocaleString("vi-VN")} lượt xem</strong>
              <span className="text-gray-400">{formatDay(current.day)}</span>
            </div>
          )}
        </div>
      </div>
      <div className="ml-9 mt-2 flex justify-between text-[10px] text-gray-500" aria-hidden="true">
        {daily
          .filter((_, index) => (daily.length - 1 - index) % labelEvery === 0)
          .map(({ day }) => <span key={day}>{formatDay(day).slice(0, 5)}</span>)}
      </div>
      <details className="mt-4 text-xs text-gray-400">
        <summary className="cursor-pointer hover:text-white">Xem dạng bảng</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/5 text-gray-500">
                <th className="py-2">Ngày</th>
                <th className="py-2 text-right">Lượt xem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 tabular-nums">
              {[...daily].reverse().map(({ day, views }) => (
                <tr key={day}>
                  <td className="py-1.5">{formatDay(day)}</td>
                  <td className="py-1.5 text-right text-gray-200">{views.toLocaleString("vi-VN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
