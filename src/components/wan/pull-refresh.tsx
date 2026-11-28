"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import { cn } from "@/lib/utils";

/*
 * 下拉刷新容器：对应鸿蒙 Refresh。
 * 触屏设备跟手下拉显示刷新指示器并触发刷新；桌面端仅作普通容器
 * （刷新入口由页面头部刷新按钮承担）。
 */

export function PullRefresh({
  onRefresh,
  refreshing,
  className,
  children,
}: {
  onRefresh: () => Promise<void> | void;
  refreshing: boolean;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations("common");
  const { pullDistance, handlers } = usePullToRefresh(onRefresh, refreshing);
  const showIndicator = pullDistance > 0;

  return (
    <div className={cn("relative", className)} {...handlers}>
      {/* 顶部刷新指示器 */}
      <div
        className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
        style={{ height: refreshing ? 36 : showIndicator ? pullDistance : 0 }}
        aria-hidden={!refreshing && !showIndicator}
      >
        <div
          className={cn(
            "h-6 w-6 animate-spin rounded-full border-2 border-pal-card-border",
            refreshing ? "border-t-pal-accent opacity-100" : "border-t-pal-accent opacity-60"
          )}
        />
        {refreshing ? (
          <span className="ml-2 text-xs text-pal-text-tertiary">
            {t("loading")}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}
