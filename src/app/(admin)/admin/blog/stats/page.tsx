import Link from "next/link";
import GlassCard from "@/components/ui/GlassCard";
import { blogPostPath } from "@/lib/seo/blog-routes";
import { formatDay } from "@/lib/post-views/range";
import { getViewDashboard } from "@/lib/post-views/stats";
import DailyViewsChart from "./DailyViewsChart";

const PERIODS = [7, 30, 90];

export default async function PostViewStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const requested = Number((await searchParams).days);
  const days = PERIODS.includes(requested) ? requested : 30;
  const stats = await getViewDashboard(days);

  const tiles = [
    { label: "Tổng lượt xem", value: stats.total },
    { label: "Hôm nay", value: stats.today },
    { label: "7 ngày qua", value: stats.last7 },
    { label: "30 ngày qua", value: stats.last30 },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white tracking-tight">Thống kê lượt xem bài viết</h1>
        <p className="text-sm text-gray-500 mt-1">
          {stats.firstDay
            ? `Bắt đầu ghi nhận từ ${formatDay(stats.firstDay)}; trước ngày này không có số liệu.`
            : "Chưa ghi nhận lượt xem nào."}{" "}
          Ngày tính theo giờ Việt Nam.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map((tile) => (
          <GlassCard key={tile.label} className="p-5 border-white/5 bg-[#0a0822]/60">
            <span className="text-xs text-gray-500 block">{tile.label}</span>
            <span className="text-2xl font-bold text-white block mt-1">{tile.value.toLocaleString("vi-VN")}</span>
          </GlassCard>
        ))}
      </div>

      <nav aria-label="Khoảng thời gian" className="flex gap-2">
        {PERIODS.map((period) => (
          <Link
            key={period}
            href={`/admin/blog/stats?days=${period}`}
            aria-current={period === days ? "page" : undefined}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              period === days
                ? "bg-pink-500 text-white"
                : "bg-white/5 text-gray-400 hover:bg-white/10 border border-white/10"
            }`}
          >
            {period} ngày
          </Link>
        ))}
      </nav>

      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-5">
        <h2 className="text-lg font-bold text-white">Lượt xem theo ngày, {days} ngày qua</h2>
        <DailyViewsChart daily={stats.daily} />
      </GlassCard>

      <GlassCard className="p-6 border-white/5 bg-[#0a0822]/60 space-y-4">
        <h2 className="text-lg font-bold text-white">Top 10 bài được xem nhiều nhất, {days} ngày qua</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/5 text-gray-500">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Bài viết</th>
                <th className="py-2.5 pr-3 text-right">Trong kỳ</th>
                <th className="py-2.5 text-right">Tổng cộng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-gray-300 tabular-nums">
              {stats.top.map((post, index) => (
                <tr key={post.id} className="hover:bg-white/5">
                  <td className="py-3 pr-3 text-gray-500">{index + 1}</td>
                  <td className="py-3 pr-3">
                    <a href={blogPostPath(post.slug)} target="_blank" rel="noreferrer" className="font-semibold text-white hover:text-pink-400">
                      {post.title}
                    </a>
                  </td>
                  <td className="py-3 pr-3 text-right font-bold text-white">{post.views.toLocaleString("vi-VN")}</td>
                  <td className="py-3 text-right text-gray-400">{post.total.toLocaleString("vi-VN")}</td>
                </tr>
              ))}
              {stats.top.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-gray-500">Chưa có lượt xem trong khoảng này.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <p className="text-xs leading-relaxed text-gray-500 max-w-3xl">
        Số liệu trên lấy từ database của website: mỗi trình duyệt được tính tối đa 1 lượt cho mỗi bài trong 30
        phút, không tính bot và quản trị viên. Pageviews trong Google Analytics 4 đếm mọi lần tải trang của khách
        đã đồng ý cookie, nên hai con số luôn khác nhau và không được cộng lại.{" "}
        <a href="https://analytics.google.com/" target="_blank" rel="noreferrer" className="text-pink-400 hover:text-white">
          Mở Google Analytics
        </a>
      </p>
    </div>
  );
}
