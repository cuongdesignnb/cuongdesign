"use client";

import GlassCard from "@/components/ui/GlassCard";
import {
  GA4_ENABLED_KEY,
  GA4_MEASUREMENT_ID_ERROR,
  GA4_MEASUREMENT_ID_KEY,
  isMeasurementId,
  normalizeMeasurementId,
} from "@/lib/analytics/config";

interface AnalyticsSettingsCardProps {
  enabled: boolean;
  measurementId: string;
  onChange: (key: typeof GA4_ENABLED_KEY | typeof GA4_MEASUREMENT_ID_KEY, value: string) => void;
}

export default function AnalyticsSettingsCard({ enabled, measurementId, onChange }: AnalyticsSettingsCardProps) {
  const valid = isMeasurementId(normalizeMeasurementId(measurementId));

  return (
    <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 id="ga4-heading" className="text-lg font-bold text-white">6. Google Analytics 4</h3>
          <p className="text-xs text-gray-500">
            Chỉ đo khách đã đồng ý cookie trên cuongdesign.net. Bộ đếm lượt xem bài viết vẫn chạy khi GA4 tắt.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby="ga4-heading"
          onClick={() => onChange(GA4_ENABLED_KEY, enabled ? "false" : "true")}
          className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-gray-300"
        >
          <span>{enabled ? "Đang bật" : "Đang tắt"}</span>
          <span
            aria-hidden="true"
            className={`relative h-6 w-11 rounded-full transition-colors ${enabled ? "bg-pink-600" : "bg-white/15"}`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${enabled ? "translate-x-5" : ""}`}
            />
          </span>
        </button>
      </div>

      <div className="max-w-sm space-y-1">
        <label htmlFor={GA4_MEASUREMENT_ID_KEY} className="text-xs text-gray-400 block font-medium">
          Measurement ID
        </label>
        <input
          id={GA4_MEASUREMENT_ID_KEY}
          type="text"
          name={GA4_MEASUREMENT_ID_KEY}
          value={measurementId}
          onChange={(event) => onChange(GA4_MEASUREMENT_ID_KEY, event.target.value)}
          placeholder="G-XXXXXXXXXX"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!valid}
          aria-describedby="ga4-id-help"
          className="glass-input w-full px-4 py-2 text-sm uppercase font-mono focus:outline-none"
        />
        <p id="ga4-id-help" className={`text-xs ${valid ? "text-gray-500" : "text-red-400"}`}>
          {valid
            ? "Lấy tại GA4: Quản trị → Luồng dữ liệu. Áp dụng ngay sau khi lưu."
            : GA4_MEASUREMENT_ID_ERROR}
        </p>
      </div>
      <p className="text-xs text-gray-500">
        Khi đổi sang ID khác, hãy bật “Đo lường nâng cao → Lượt xem trang → Thay đổi trang dựa trên sự kiện trong nhật
        ký trình duyệt” ở luồng dữ liệu mới. Nếu không, GA4 chỉ ghi nhận trang đầu tiên khách mở.
      </p>
    </GlassCard>
  );
}
