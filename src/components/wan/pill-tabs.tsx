"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/*
 * 横向滚动胶囊分类条：复刻鸿蒙 ProjectTabBar / TreeDetail 二级目录条。
 * - 高 50、space 8、弹簧回弹、滚动条隐藏
 * - 胶囊：13px、px-3.5 py-1.5、圆角全胶囊；选中 pillBg+Medium 深字，未选 cardBg 灰字
 * - 选中项自动滚动到条中央（对应 scroller.scrollToIndex(CENTER)）
 */

export interface PillTabItem {
  id: number;
  name: string;
}

interface PillTabsProps {
  items: PillTabItem[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  className?: string;
}

export function PillTabs({ items, selectedId, onSelect, className }: PillTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<number, HTMLButtonElement>());

  // 选中项滚到可视中央（250ms，对应鸿蒙 250ms EaseOut）
  useEffect(() => {
    if (selectedId === null) {
      return;
    }
    const container = containerRef.current;
    const item = itemRefs.current.get(selectedId);
    if (!container || !item) {
      return;
    }
    const target =
      item.offsetLeft - (container.clientWidth - item.clientWidth) / 2;
    container.scrollTo({ left: Math.max(target, 0), behavior: "smooth" });
  }, [selectedId]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "scrollbar-none flex h-[50px] items-center gap-2 overflow-x-auto px-3 pt-1 pb-1",
        className
      )}
    >
      {items.map((item) => {
        const active = item.id === selectedId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              if (el) {
                itemRefs.current.set(item.id, el);
              } else {
                itemRefs.current.delete(item.id);
              }
            }}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-pressed={active}
            className={cn(
              "shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] transition-colors duration-250",
              active
                ? "bg-pal-pill font-medium text-pal-text-primary shadow-pill"
                : "bg-pal-card text-pal-text-secondary hover:text-pal-text-primary"
            )}
          >
            {item.name}
          </button>
        );
      })}
    </div>
  );
}
