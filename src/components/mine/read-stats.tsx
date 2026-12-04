"use client";

import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { GlassCard } from "@/components/wan/glass-card";
import { useHistory } from "@/hooks/use-history";
import { buildReadTrend, sumReadTrend } from "@/lib/history";
import { cn } from "@/lib/utils";
import { TrendBars } from "./trend-bars";

/*
 * 阅读统计卡（Web 新增）：今日阅读篇数 + 近 7 日柱状图。
 *
 * 数据全部来自本地足迹（wanandroid 没有浏览记录接口），因此不需要 SSR：
 * 服务端 / 水合首帧没有 localStorage，先画骨架；水合后若一条记录都没有就整块不渲染
 * —— 空白的统计卡片只是噪音，不该占「我的」页的位置。
 *
 * anchorMs 与积分概览共用同一个服务端渲染时刻：两张图的「今天」永远对得上。
 */

const TREND_DAYS = 7;
const SKELETON_KEYS = [0, 1, 2];

export function ReadStatsCard({ anchorMs }: { anchorMs: number }) {
  const t = useTranslations();
  const { entries, ready } = useHistory();

  if (!ready) {
    return <ReadStatsSkeleton />;
  }
  if (entries.length === 0) {
    return null;
  }

  const trend = buildReadTrend(entries, anchorMs, TREND_DAYS);
  const today = trend.at(-1)?.count ?? 0;
  const week = sumReadTrend(trend);
  const chartLabel = trend.map((point) => `${point.label} ${point.count}`).join("，");

  return (
    <GlassCard variant="lg" className="mx-4 mt-4 p-4.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-medium text-pal-text-primary">{t("mine.readTitle")}</h2>
        <p
          className={cn(
            "shrink-0 text-[13px]",
            today > 0 ? "font-medium text-pal-accent" : "text-pal-text-tertiary",
          )}
        >
          {t("mine.readToday", { count: today })}
          <span className="mx-1.5 text-pal-text-tertiary">·</span>
          <span className="font-normal text-pal-text-tertiary">
            {t("mine.readWeek", { count: week })}
          </span>
        </p>
      </div>
      <TrendBars
        className="mt-4"
        ariaLabel={chartLabel}
        points={trend.map((point) => ({ key: point.key, label: point.label, value: point.count }))}
      />
    </GlassCard>
  );
}

/** 阅读统计骨架：与卡片同高，水合后换成真实内容时不跳版 */
function ReadStatsSkeleton() {
  return (
    <GlassCard
      variant="lg"
      aria-hidden
      data-testid="read-stats-skeleton"
      className="mx-4 mt-4 p-4.5"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-20 rounded-md" />
        <Skeleton className="h-4 w-28 rounded-md" />
      </div>
      <div className="mt-4 flex h-28 items-end gap-2">
        {SKELETON_KEYS.map((key) => (
          <Skeleton key={key} className="h-full flex-1 rounded-md" />
        ))}
      </div>
    </GlassCard>
  );
}
