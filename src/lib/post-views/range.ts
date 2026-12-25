export const VIEW_TIME_ZONE = "Asia/Ho_Chi_Minh";

export const VIEW_RANGE_PRESETS = {
  all: "Toàn bộ thời gian",
  today: "Hôm nay",
  "7d": "7 ngày qua",
  "30d": "30 ngày qua",
  "90d": "90 ngày qua",
} as const;

const PRESET_DAYS = [["today", 1], ["7d", 7], ["30d", 30], ["90d", 90]] as const;

export type ViewRangeKey = keyof typeof VIEW_RANGE_PRESETS | "custom";

export interface ViewRange {
  key: ViewRangeKey;
  label: string;
  /** Inclusive calendar days, YYYY-MM-DD. Null means unbounded. */
  from: string | null;
  to: string | null;
}

/** Calendar day in Vietnam, YYYY-MM-DD. */
export function viewDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: VIEW_TIME_ZONE }).format(now);
}

/** A DATE column value for a calendar day. */
export function dayToDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function addDays(day: string, amount: number): string {
  const date = dayToDate(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function listDays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

export function formatDay(day: string): string {
  return day.split("-").reverse().join("/");
}

function validDay(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = dayToDate(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function parseViewRange(
  params: { range?: unknown; from?: unknown; to?: unknown },
  today = viewDay(),
): ViewRange {
  if (params.range === "custom") {
    const a = validDay(params.from);
    const b = validDay(params.to);
    if (a || b) {
      const [from, to] = a && b && a > b ? [b, a] : [a, b];
      const label = [from && `từ ${formatDay(from)}`, to && `đến ${formatDay(to)}`]
        .filter(Boolean)
        .join(" ");
      return { key: "custom", label, from, to };
    }
  }
  const preset = PRESET_DAYS.find(([key]) => key === params.range);
  if (preset) {
    const [key, days] = preset;
    return { key, label: VIEW_RANGE_PRESETS[key], from: addDays(today, 1 - days), to: today };
  }
  return { key: "all", label: VIEW_RANGE_PRESETS.all, from: null, to: null };
}
