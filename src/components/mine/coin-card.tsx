"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, use, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GlassCard } from "@/components/wan/glass-card";
import { ErrorCard } from "@/components/wan/states";
import { useCoinRecords } from "@/hooks/mine-queries";
import { formatMonthDayTime } from "@/lib/format/time";
import { buildCoinTrend, signedCoin, sumCoinTrend } from "@/lib/wan/coin-trend";
import { isNotLoggedInError } from "@/lib/wan/error";
import type { CoinRecord, PageData } from "@/lib/wan/models";
import { cn } from "@/lib/utils";
import type { Prefetched } from "./types";

/*
 * 积分概览卡（Web 新增）：近 7 日积分柱状图 + 可展开的积分明细。
 *
 * 数据链路：RSC 预取首屏（promise）→ use() 在 Suspense 内流式接住 → useCoinRecords
 * 接管后续分页；预取失败 / 未登录时 initial 为 undefined，照常经 /api/wan 取数。
 *
 * 趋势按 anchorMs（服务端渲染时刻）分日：同一份记录在 SSR 与水合后得到完全相同的柱子，
 * 不会因为客户端与服务端时区不同、或跨零点而抖动。
 *
 * 明细同样是「预览式」：默认只露 5 条，点「加载更多」每次再放 5 条（不够时才取下一页），
 * 免得展开后一整页 20 条把下面的内容面板和设置挤到天边。趋势图始终按全部已加载记录计算。
 */

const TREND_DAYS = 7;
/** 明细默认展示条数 / 每次「加载更多」的步长（与内容面板一致：仪表盘预览而非整页列表） */
const PREVIEW_COUNT = 5;
const BAR_MAX_HEIGHT = 72;
const BAR_MIN_HEIGHT = 8;
const BAR_KEYS = Array.from({ length: TREND_DAYS }, (_, index) => index);

export function CoinSection({
  promise,
  anchorMs,
}: {
  promise: Prefetched<CoinRecord>;
  anchorMs: number;
}) {
  return (
    <Suspense fallback={<CoinCardSkeleton />}>
      {promise ? (
        <CoinWithPrefetch promise={promise} anchorMs={anchorMs} />
      ) : (
        <CoinCard initial={undefined} anchorMs={anchorMs} />
      )}
    </Suspense>
  );
}

function CoinWithPrefetch({
  promise,
  anchorMs,
}: {
  promise: Promise<PageData<CoinRecord> | null>;
  anchorMs: number;
}) {
  const initial = use(promise);
  return <CoinCard initial={initial ?? undefined} anchorMs={anchorMs} />;
}

function CoinCard({ initial, anchorMs }: { initial?: PageData<CoinRecord>; anchorMs: number }) {
  const t = useTranslations();
  const query = useCoinRecords(initial);
  const [expanded, setExpanded] = useState(false);
  const [visible, setVisible] = useState(PREVIEW_COUNT);
  const records = query.data?.pages.flatMap((page) => page.items) ?? [];

  if (query.isPending) {
    return <CoinCardSkeleton />;
  }
  if (query.isError && records.length === 0) {
    // 会话失效（-1001）：整块交给外层按登录态收起，而不是给一个注定再次失败的「重试」
    if (isNotLoggedInError(query.error)) {
      return null;
    }
    return (
      <GlassCard variant="lg" className="mx-4 mt-4 p-4.5">
        <ErrorCard error={query.error} onRetry={() => void query.refetch()} />
      </GlassCard>
    );
  }

  const hasMore = visible < records.length || Boolean(query.hasNextPage);
  // 每次点击多露 PREVIEW_COUNT 条：已加载的还没露完就先放，不够（且还有下一页）才去取
  const loadMore = () => {
    setVisible((current) => current + PREVIEW_COUNT);
    if (visible >= records.length && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  };

  const trend = buildCoinTrend(records, anchorMs, TREND_DAYS);
  const weekTotal = sumCoinTrend(trend);
  const peak = Math.max(0, ...trend.map((point) => point.total));
  const chartLabel = trend.map((point) => `${point.label} ${signedCoin(point.total)}`).join("，");

  return (
    <GlassCard variant="lg" className="mx-4 mt-4 p-4.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-medium text-pal-text-primary">{t("mine.coinTitle")}</h2>
        <p
          className={cn(
            "shrink-0 text-[13px]",
            weekTotal > 0 ? "font-medium text-pal-accent" : "text-pal-text-tertiary",
          )}
        >
          {weekTotal === 0
            ? t("mine.coinWeekEmpty")
            : t("mine.coinWeekGain", { count: signedCoin(weekTotal) })}
        </p>
      </div>

      {/* 近 7 日柱状图：数值为 0 的日子只画一条基线 */}
      <div role="img" aria-label={chartLabel} className="mt-4 flex items-end gap-2">
        {trend.map((point) => {
          const value = Math.max(0, point.total);
          const height =
            value === 0 ? 3 : Math.max(BAR_MIN_HEIGHT, Math.round((value / peak) * BAR_MAX_HEIGHT));
          return (
            <div key={point.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="h-3.5 text-[10px] leading-none text-pal-text-tertiary">
                {value === 0 ? "" : value}
              </span>
              <div className="flex h-[72px] w-full items-end justify-center">
                <div
                  style={{ height }}
                  className={cn(
                    "w-full max-w-7 rounded-t-md",
                    value === 0 ? "bg-pal-card-border" : "bg-pal-accent",
                  )}
                />
              </div>
              <span className="text-[10px] leading-none text-pal-text-tertiary">{point.label}</span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
        className="mt-3 flex h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-full text-[13px] text-pal-text-secondary hover:bg-pal-muted hover:text-pal-text-primary"
      >
        {expanded ? t("mine.coinDetailCollapse") : t("mine.coinDetailExpand")}
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {expanded ? (
        records.length === 0 ? (
          <p className="py-6 text-center text-sm text-pal-text-tertiary">{t("mine.coinEmpty")}</p>
        ) : (
          <>
            <ul className="divide-y divide-pal-card-border">
              {records.slice(0, visible).map((record) => (
                <CoinRecordRow key={record.id} record={record} />
              ))}
            </ul>
            {hasMore ? (
              <Button
                variant="ghost"
                disabled={query.isFetchingNextPage}
                onClick={loadMore}
                className="mt-2 h-9 w-full text-pal-accent hover:text-pal-accent"
              >
                {query.isFetchingNextPage ? t("common.loading") : t("mine.loadMore")}
              </Button>
            ) : (
              <p className="py-3 text-center text-xs text-pal-text-tertiary">{t("list.noMore")}</p>
            )}
          </>
        )
      ) : null}
    </GlassCard>
  );
}

function CoinRecordRow({ record }: { record: CoinRecord }) {
  const t = useTranslations();
  const hasReason = record.reason !== "";
  const reason = hasReason ? record.reason : t("mine.coinUnknownReason");
  // desc 通常就是「时间 + reason + 积分」的复述（含 reason），原样再放一行只是噪音；
  // 只有它带了 reason 之外的信息（或 reason 为空）才作为副标题展示
  const showDesc = record.desc !== "" && (!hasReason || !record.desc.includes(record.reason));
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-pal-text-primary">{reason}</p>
        {showDesc ? <p className="truncate text-xs text-pal-text-tertiary">{record.desc}</p> : null}
      </div>
      <div className="shrink-0 text-right">
        <p
          className={cn(
            "text-sm font-medium",
            record.coinCount > 0 ? "text-pal-accent" : "text-pal-text-secondary",
          )}
        >
          {signedCoin(record.coinCount)}
        </p>
        <p className="text-[11px] text-pal-text-tertiary">{formatMonthDayTime(record.date)}</p>
      </div>
    </li>
  );
}

/** 积分卡骨架：SSR 预取在途（Suspense fallback）与客户端首取共用 */
export function CoinCardSkeleton() {
  return (
    <GlassCard
      variant="lg"
      aria-hidden
      data-testid="coin-card-skeleton"
      className="mx-4 mt-4 p-4.5"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-20 rounded-md" />
        <Skeleton className="h-4 w-24 rounded-md" />
      </div>
      <div className="mt-4 flex h-28 items-end gap-2">
        {BAR_KEYS.map((key) => (
          <Skeleton key={key} className="h-full flex-1 rounded-md" />
        ))}
      </div>
    </GlassCard>
  );
}
