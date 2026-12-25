export const GA4_ENABLED_KEY = "ga4_enabled";
export const GA4_MEASUREMENT_ID_KEY = "ga4_measurement_id";
export const GA4_SETTING_KEYS = [GA4_ENABLED_KEY, GA4_MEASUREMENT_ID_KEY] as const;

/** Used until an administrator saves the setting for the first time. */
export const DEFAULT_GA4_MEASUREMENT_ID = "G-EYT41LMH9Y";

export const GA4_MEASUREMENT_ID_ERROR =
  "Measurement ID không hợp lệ. Định dạng đúng: G- và 10 chữ cái hoặc chữ số, ví dụ G-XXXXXXXXXX.";

export function normalizeMeasurementId(value: string): string {
  return value.trim().toUpperCase();
}

export function isMeasurementId(value: string): boolean {
  return /^G-[A-Z0-9]{10}$/.test(value);
}

/** The property the public site may report to, or null when GA4 is off or the stored value is unusable. */
export function resolveMeasurementId(settings: Array<{ key: string; value: string }>): string | null {
  const values = new Map(settings.map(({ key, value }) => [key, value]));
  if ((values.get(GA4_ENABLED_KEY) ?? "true") !== "true") return null;
  const id = normalizeMeasurementId(values.get(GA4_MEASUREMENT_ID_KEY) ?? DEFAULT_GA4_MEASUREMENT_ID);
  return isMeasurementId(id) ? id : null;
}

/** Validates the GA4 keys of a settings form and returns the values to store. Other keys pass through. */
export function normalizeAnalyticsSettings(values: Record<string, string>): Record<string, string> {
  const next = { ...values };
  if (GA4_ENABLED_KEY in next && !["true", "false"].includes(next[GA4_ENABLED_KEY])) {
    throw new Error("Trạng thái bật/tắt GA4 không hợp lệ.");
  }
  if (GA4_MEASUREMENT_ID_KEY in next) {
    next[GA4_MEASUREMENT_ID_KEY] = normalizeMeasurementId(next[GA4_MEASUREMENT_ID_KEY]);
    if (!isMeasurementId(next[GA4_MEASUREMENT_ID_KEY])) throw new Error(GA4_MEASUREMENT_ID_ERROR);
  }
  return next;
}
