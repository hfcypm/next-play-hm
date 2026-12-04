"use client";

import { motion } from "motion/react";
import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

/*
 * 分段控件（iOS 风格）：「我的」页内容 Tab（收藏 / 我的分享 / 足迹）。
 * - 槽位等宽，选中滑块按自身宽度百分比弹簧平移（与底栏滑块同一套手感）
 * - 无障碍：role=tablist / tab，roving tabindex，左右方向键切换并移动焦点
 */

const SPRING = { type: "spring" as const, stiffness: 300, damping: 26, mass: 1 };

export interface SegmentedTab<K extends string> {
  key: K;
  label: string;
}

export function SegmentedTabs<K extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: readonly SegmentedTab<K>[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
}) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.key === value),
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0 || tabs.length === 0) {
      return;
    }
    event.preventDefault();
    const nextIndex = (activeIndex + delta + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    if (next === undefined) {
      return;
    }
    onChange(next.key);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="tablist"
      onKeyDown={onKeyDown}
      className={cn("relative flex h-10 items-center rounded-full bg-pal-muted p-1", className)}
    >
      {/* 选中滑块：槽位等宽 → 自身宽度的 N% 即一个槽位 */}
      <motion.div
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-full bg-pal-pill shadow-pill"
        style={{ width: `calc((100% - 0.5rem) / ${Math.max(tabs.length, 1)})` }}
        animate={{ x: `${activeIndex * 100}%` }}
        transition={SPRING}
      />
      {tabs.map((tab, index) => {
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`mine-tab-${tab.key}`}
            aria-selected={active}
            aria-controls={`mine-panel-${tab.key}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.key)}
            className={cn(
              "relative z-10 flex h-full min-w-0 flex-1 cursor-pointer items-center justify-center rounded-full px-2 text-[13px] transition-colors",
              active
                ? "font-medium text-pal-text-primary"
                : "text-pal-text-secondary hover:text-pal-text-primary",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
