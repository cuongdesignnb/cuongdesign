"use client";

import { useState } from "react";
import { updateSettings } from "@/app/actions/settings";
import GlassCard from "@/components/ui/GlassCard";
import Button from "@/components/ui/Button";
import AnalyticsSettingsCard from "@/components/admin/AnalyticsSettingsCard";
import {
  DEFAULT_GA4_MEASUREMENT_ID,
  GA4_MEASUREMENT_ID_KEY,
  normalizeAnalyticsSettings,
} from "@/lib/analytics/config";
import { Save, CheckCircle, ShieldAlert } from "lucide-react";

interface AdminSettingsFormProps {
  initialSettings: Record<string, string>;
  configuredSecrets: {
    textApiKey: boolean;
    imageApiKey: boolean;
    smtpPass: boolean;
    telegramBotToken: boolean;
  };
}

export default function AdminSettingsForm({
  initialSettings,
  configuredSecrets,
}: AdminSettingsFormProps) {
  const [settings, setSettings] = useState({
    theme_primary_color: initialSettings.theme_primary_color || "#ec4899",
    theme_secondary_color: initialSettings.theme_secondary_color || "#8b5cf6",
    smtp_host: initialSettings.smtp_host || "",
    smtp_port: initialSettings.smtp_port || "587",
    smtp_user: initialSettings.smtp_user || "",
    smtp_pass: "",
    smtp_from: initialSettings.smtp_from || "",
    admin_receive_email: initialSettings.admin_receive_email || "",
    telegram_bot_token: "",
    telegram_chat_id: initialSettings.telegram_chat_id || "",
    ai_chat_prompt: initialSettings.ai_chat_prompt || "",
    ai_writer_prompt: initialSettings.ai_writer_prompt || "",
    openai_text_api_key: "",
    openai_base_url: initialSettings.openai_base_url || "https://modelapi.vn/v1",
    openai_wire_api: initialSettings.openai_wire_api || "chat_completions",
    openai_text_model:
      initialSettings.openai_text_model ||
      initialSettings.openai_model ||
      "gpt-5.5",
    openai_reasoning_effort:
      initialSettings.openai_reasoning_effort || "high",
    openai_max_tokens: initialSettings.openai_max_tokens || "4096",
    openai_image_api_key: "",
    openai_image_base_url:
      initialSettings.openai_image_base_url || "https://api.openai.com/v1",
    openai_image_model: initialSettings.openai_image_model || "gpt-image-2",
    openai_image_quality: initialSettings.openai_image_quality || "medium",
    ai_queue_auto_enabled: initialSettings.ai_queue_auto_enabled || "false",
    ai_queue_batch_limit: initialSettings.ai_queue_batch_limit || "5",
    contact_email: initialSettings.contact_email || "",
    contact_phone: initialSettings.contact_phone || "",
    contact_zalo: initialSettings.contact_zalo || "",
    contact_location: initialSettings.contact_location || "",
    contact_facebook: initialSettings.contact_facebook || "",
    contact_github: initialSettings.contact_github || "",
    ga4_enabled: initialSettings.ga4_enabled ?? "true",
    ga4_measurement_id: initialSettings.ga4_measurement_id ?? DEFAULT_GA4_MEASUREMENT_ID,
  });

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setSettings((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("idle");
    let values: Record<string, string>;
    try {
      values = normalizeAnalyticsSettings(settings);
    } catch {
      // The card shows what is wrong next to the field.
      document.getElementById(GA4_MEASUREMENT_ID_KEY)?.focus();
      setStatus("error");
      return;
    }
    setLoading(true);

    const result = await updateSettings(values);

    if (result.success) {
      setStatus("success");
      setSettings((current) => ({
        ...current,
        ga4_measurement_id: values.ga4_measurement_id,
        openai_text_api_key: "",
        openai_image_api_key: "",
        smtp_pass: "",
        telegram_bot_token: "",
      }));
      
      // Dynamically apply primary color change to the root variables for immediate client preview
      document.documentElement.style.setProperty("--primary-color", settings.theme_primary_color);
      document.documentElement.style.setProperty("--secondary-color", settings.theme_secondary_color);
    } else {
      setStatus("error");
    }
    setLoading(false);
  };

  return (
    <form onSubmit={handleSave} className="space-y-8 text-left">
      {/* Visual Settings */}
      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
        <h3 className="text-lg font-bold text-white">1. Cấu hình Màu sắc Theme</h3>
        <p className="text-xs text-gray-500">Màu sắc chủ đạo (Accent colors) của website chính và trang quản trị.</p>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-xs text-gray-400 block font-medium">Màu chủ đạo chính (Primary color HEX)</label>
            <div className="flex gap-3 items-center">
              <input
                type="color"
                name="theme_primary_color"
                value={settings.theme_primary_color}
                onChange={handleChange}
                className="w-10 h-10 border-0 rounded bg-transparent cursor-pointer"
              />
              <input
                type="text"
                name="theme_primary_color"
                value={settings.theme_primary_color}
                onChange={handleChange}
                placeholder="#ec4899"
                className="glass-input px-4 py-2 text-sm grow uppercase font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-gray-400 block font-medium">Màu chủ đạo phụ (Secondary color HEX)</label>
            <div className="flex gap-3 items-center">
              <input
                type="color"
                name="theme_secondary_color"
                value={settings.theme_secondary_color}
                onChange={handleChange}
                className="w-10 h-10 border-0 rounded bg-transparent cursor-pointer"
              />
              <input
                type="text"
                name="theme_secondary_color"
                value={settings.theme_secondary_color}
                onChange={handleChange}
                placeholder="#8b5cf6"
                className="glass-input px-4 py-2 text-sm grow uppercase font-mono"
              />
            </div>
          </div>
        </div>
      </GlassCard>

      {/* SMTP Email Settings */}
      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
        <h3 className="text-lg font-bold text-white">2. Cấu hình Email SMTP & Báo cáo</h3>
        <p className="text-xs text-gray-500">Thiết lập SMTP để gửi email đơn hàng, hóa đơn và email nhận source code.</p>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">SMTP Host</label>
            <input
              type="text"
              name="smtp_host"
              value={settings.smtp_host}
              onChange={handleChange}
              placeholder="smtp.gmail.com"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">SMTP Port</label>
            <input
              type="text"
              name="smtp_port"
              value={settings.smtp_port}
              onChange={handleChange}
              placeholder="587"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Email người gửi (SMTP From)</label>
            <input
              type="text"
              name="smtp_from"
              value={settings.smtp_from}
              onChange={handleChange}
              placeholder='"CUONG DESIGN" <noreply@cuongdesign.com>'
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">SMTP Username</label>
            <input
              type="text"
              name="smtp_user"
              value={settings.smtp_user}
              onChange={handleChange}
              placeholder="user@gmail.com"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">SMTP Password</label>
            <input
              type="password"
              name="smtp_pass"
              value={settings.smtp_pass}
              onChange={handleChange}
              placeholder={configuredSecrets.smtpPass ? "Đã cấu hình - để trống để giữ nguyên" : "••••••••"}
              autoComplete="new-password"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs text-gray-400 block font-medium">Email Admin nhận thông báo *</label>
          <input
            type="email"
            name="admin_receive_email"
            value={settings.admin_receive_email}
            onChange={handleChange}
            placeholder="admin@cuongdesign.com"
            className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none"
          />
        </div>
      </GlassCard>

      {/* Telegram Webhook Settings */}
      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
        <h3 className="text-lg font-bold text-white">3. Cấu hình Telegram Notification</h3>
        <p className="text-xs text-gray-500">Nhận thông báo đơn hàng và liên hệ tức thì qua Telegram Bot.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Telegram Bot Token</label>
            <input
              type="text"
              name="telegram_bot_token"
              value={settings.telegram_bot_token}
              onChange={handleChange}
              placeholder={configuredSecrets.telegramBotToken ? "Đã cấu hình - để trống để giữ nguyên" : "7328919:AAEfK..."}
              autoComplete="new-password"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Telegram Chat ID</label>
            <input
              type="text"
              name="telegram_chat_id"
              value={settings.telegram_chat_id}
              onChange={handleChange}
              placeholder="-1001898762"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>
      </GlassCard>

      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-5">
        <div>
          <h3 className="text-lg font-bold text-white">AI Writer, Image và Scheduler</h3>
          <p className="text-xs text-gray-500 mt-1">
            Dùng API key riêng cho nội dung và hình ảnh. Để trống key khi lưu nếu không muốn thay đổi key hiện tại.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">AI Provider Base URL</label>
            <input
              type="url"
              name="openai_base_url"
              value={settings.openai_base_url}
              onChange={handleChange}
              placeholder="https://modelapi.vn/v1"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Wire API viết bài</label>
            <select
              name="openai_wire_api"
              value={settings.openai_wire_api}
              onChange={handleChange}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            >
              <option value="chat_completions">Chat Completions</option>
              <option value="responses">Responses API</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">AI Provider API key viết bài</label>
            <input
              type="password"
              name="openai_text_api_key"
              value={settings.openai_text_api_key}
              onChange={handleChange}
              placeholder={configuredSecrets.textApiKey ? "Đã cấu hình - để trống để giữ nguyên" : "sk-..."}
              autoComplete="new-password"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Model viết bài</label>
            <input
              type="text"
              name="openai_text_model"
              value={settings.openai_text_model}
              onChange={handleChange}
              placeholder="gpt-5.5"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Reasoning Effort</label>
            <select
              name="openai_reasoning_effort"
              value={settings.openai_reasoning_effort}
              onChange={handleChange}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            >
              <option value="none">None</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="xhigh">XHigh</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Max Output Tokens</label>
            <input
              type="number"
              name="openai_max_tokens"
              value={settings.openai_max_tokens}
              onChange={handleChange}
              min={1}
              max={128000}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">OpenAI Image Base URL</label>
            <input
              type="url"
              name="openai_image_base_url"
              value={settings.openai_image_base_url}
              onChange={handleChange}
              placeholder="https://api.openai.com/v1"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">OpenAI API key sinh ảnh</label>
            <input
              type="password"
              name="openai_image_api_key"
              value={settings.openai_image_api_key}
              onChange={handleChange}
              placeholder={configuredSecrets.imageApiKey ? "Đã cấu hình - để trống để giữ nguyên" : "sk-..."}
              autoComplete="new-password"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Chất lượng ảnh</label>
            <select
              name="openai_image_quality"
              value={settings.openai_image_quality}
              onChange={handleChange}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="auto">Auto</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Model sinh ảnh</label>
            <input
              type="text"
              name="openai_image_model"
              value={settings.openai_image_model}
              onChange={handleChange}
              placeholder="gpt-image-2"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Chạy lịch tự động phía server</label>
            <select
              name="ai_queue_auto_enabled"
              value={settings.ai_queue_auto_enabled}
              onChange={handleChange}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            >
              <option value="false">Tắt</option>
              <option value="true">Bật</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Số bài tối đa mỗi lượt</label>
            <input
              type="number"
              name="ai_queue_batch_limit"
              value={settings.ai_queue_batch_limit}
              onChange={handleChange}
              min={1}
              max={20}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>
      </GlassCard>

      {/* AI Chatbot & Writer Settings */}
      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
        <h3 className="text-lg font-bold text-white">4. Cấu hình AI Copilot (Chatbot & Viết bài)</h3>
        <p className="text-xs text-gray-500">Thiết lập System Prompt để định hướng câu trả lời của AI Chatbot và AI Writer.</p>

        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">AI Chatbot System Prompt (Tư vấn khách hàng)</label>
            <textarea
              name="ai_chat_prompt"
              value={settings.ai_chat_prompt}
              onChange={handleChange}
              placeholder="Bạn là trợ lý ảo AI của Cuong Design. Hãy tư vấn nhiệt tình về các dịch vụ: thiết kế UI/UX, lập trình web (Next.js, React), landing page..."
              rows={4}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none resize-y"
            />
            <span className="text-[10px] text-gray-500 block">Dùng để hướng dẫn AI khi chat với khách hàng trên landing page.</span>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">AI Writer System Prompt (Tạo bài viết SEO)</label>
            <textarea
              name="ai_writer_prompt"
              value={settings.ai_writer_prompt}
              onChange={handleChange}
              placeholder="Bạn là chuyên gia Content SEO hàng đầu. Viết bài viết blog dài tối thiểu 1500 từ..."
              rows={4}
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none resize-y"
            />
            <span className="text-[10px] text-gray-500 block">Dùng để hướng dẫn AI khi chi tiết bài viết sinh tự động.</span>
          </div>
        </div>
      </GlassCard>

      {/* Contact Info Settings */}
      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
        <h3 className="text-lg font-bold text-white">5. Cấu hình Thông tin liên hệ</h3>
        <p className="text-xs text-gray-500">Thiết lập các thông tin liên hệ hiển thị ở chân trang (Footer), trang liên hệ, nút Zalo, và các vị trí khác.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Email liên hệ</label>
            <input
              type="email"
              name="contact_email"
              value={settings.contact_email}
              onChange={handleChange}
              placeholder="contact@cuongdesign.com"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Số điện thoại / Hotline</label>
            <input
              type="text"
              name="contact_phone"
              value={settings.contact_phone}
              onChange={handleChange}
              placeholder="0963.456.789"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Đường dẫn Zalo</label>
            <input
              type="text"
              name="contact_zalo"
              value={settings.contact_zalo}
              onChange={handleChange}
              placeholder="https://zalo.me/0963456789"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Địa chỉ / Vị trí</label>
            <input
              type="text"
              name="contact_location"
              value={settings.contact_location}
              onChange={handleChange}
              placeholder="Hồ Chí Minh City, Vietnam"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Đường dẫn Facebook</label>
            <input
              type="text"
              name="contact_facebook"
              value={settings.contact_facebook}
              onChange={handleChange}
              placeholder="https://facebook.com/cuongdesign"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 block font-medium">Đường dẫn GitHub</label>
            <input
              type="text"
              name="contact_github"
              value={settings.contact_github}
              onChange={handleChange}
              placeholder="https://github.com/cuongdesignnb"
              className="glass-input w-full px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        </div>
      </GlassCard>

      <AnalyticsSettingsCard
        enabled={settings.ga4_enabled === "true"}
        measurementId={settings.ga4_measurement_id}
        onChange={(key, value) => setSettings((current) => ({ ...current, [key]: value }))}
      />

      {/* Save Button & Feedback status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {status === "success" && (
            <div className="flex items-center space-x-2 text-green-400 font-semibold text-sm">
              <CheckCircle className="w-5 h-5" />
              <span>Đã lưu cấu hình thành công!</span>
            </div>
          )}
          {status === "error" && (
            <div className="flex items-center space-x-2 text-red-400 font-semibold text-sm">
              <ShieldAlert className="w-5 h-5" />
              <span>Có lỗi phát sinh khi lưu cấu hình.</span>
            </div>
          )}
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 px-8"
        >
          <Save className="w-4 h-4" />
          <span>{loading ? "Đang lưu..." : "Lưu tất cả Cài đặt"}</span>
        </Button>
      </div>

    </form>
  );
}
