"use client";

import { cn } from "@/lib/utils";

/*
 * 近 7 日柱状图（积分概览与阅读统计共用）：
 * - 7 根等宽柱子，数值直接标在柱顶（0 只画一条基线，不标数字）
 * - 柱子高度按「窗口内峰值」归一化；峰值全为 0 时不会除零
 * - 无障碍：整张图是一个 role=img，aria-label 逐日给出「日期 数值」
 */

const BAR_MAX_HEIGHT = 72;
const BAR_MIN_HEIGHT = 8;
/** 0 值柱子的高度：一条贴底的细线 */
const BAR_ZERO_HEIGHT = 3;

export interface TrendPoint {
  key: string;
  label: string;
  value: number;
}

export function TrendBars({
  points,
  ariaLabel,
  className,
}: {
  points: readonly TrendPoint[];
  ariaLabel: string;
  className?: string;
}) {
  const peak = Math.max(0, ...points.map((point) => Math.max(0, point.value)));
  return (
    <div role="img" aria-label={ariaLabel} className={cn("flex items-end gap-2", className)}>
      {points.map((point) => {
        const value = Math.max(0, point.value);
        const height =
          value === 0
            ? BAR_ZERO_HEIGHT
            : Math.max(BAR_MIN_HEIGHT, Math.round((value / peak) * BAR_MAX_HEIGHT));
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
  );
}
