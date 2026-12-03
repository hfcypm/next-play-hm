"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/*
 * 自绘滚动条 + 阅读进度浮标：复刻鸿蒙 ScrollBarIndicatorView 的完整规格 ——
 * - thumb：宽 5、距右缘 4、低饱和半透明（深色主题反色），长度 = 视口/内容比
 *   （最小 36、上限轨道 20%），位置随滚动进度
 * - 浮标：thumb 左侧主题化毛玻璃胶囊（浅色=白玻璃灰字，深色=深玻璃浅字），
 *   高 22，显示 N%（向下取整、最小 1%），垂直中心锚定 thumb 中心且夹在屏内
 * - 显隐：滚动时出现、停滚 700ms 消失，200ms 透明度过渡；进度 <1% 不显示
 * 滚动源：默认 window，可传容器 ref（对应鸿蒙由 onScroll 逐帧驱动）。
 * 原生滚动条由详情页挂载 hide-native-scrollbar class 隐藏，避免双重滚动条。
 */

const HIDE_DELAY_MS = 700;
const MIN_THUMB = 36;
/** thumb 上限：轨道高度的 20%——按视口/内容比算出的 thumb 普遍偏高，压矮到紧凑水位 */
const MAX_THUMB_RATIO = 0.2;
const EDGE = 4;
const BUBBLE_H = 22;

export function ScrollBarIndicator({ container }: { container?: RefObject<HTMLElement | null> }) {
  const [metrics, setMetrics] = useState({ progress: 0, view: 0, content: 0 });
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    const read = () => {
      if (container?.current) {
        const el = container.current;
        return { top: el.scrollTop, content: el.scrollHeight, view: el.clientHeight };
      }
      const doc = document.documentElement;
      return { top: window.scrollY, content: doc.scrollHeight, view: window.innerHeight };
    };
    const apply = () => {
      const { top, content, view } = read();
      const max = content - view;
      const progress = max > 0 ? Math.min(Math.max(top / max, 0), 1) : 0;
      setMetrics({ progress, view, content });
      setVisible(progress >= 0.01 && max > 0);
      if (hideTimer.current !== null) {
        window.clearTimeout(hideTimer.current);
      }
      hideTimer.current = window.setTimeout(() => setVisible(false), HIDE_DELAY_MS);
    };
    // 滚动事件按帧合并：每个 scroll 事件都 setState 会在长文里造成无谓的重渲染
    let pending: number | null = null;
    const schedule = () => {
      if (pending !== null) {
        return;
      }
      pending = requestAnimationFrame(() => {
        pending = null;
        apply();
      });
    };
    // 初帧经 rAF 读取（避免 effect 内同步 setState）
    const raf = requestAnimationFrame(apply);
    const target: HTMLElement | Window = container?.current ?? window;
    target.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      if (pending !== null) {
        cancelAnimationFrame(pending);
      }
      target.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (hideTimer.current !== null) {
        window.clearTimeout(hideTimer.current);
        hideTimer.current = null;
      }
    };
  }, [container]);

  const { progress, view, content } = metrics;
  const scrollable = content > view && view > 0;
  if (!scrollable) {
    return null;
  }

  const thumbLen = Math.min(
    Math.max(Math.round((view / content) * view), MIN_THUMB),
    Math.round(view * MAX_THUMB_RATIO),
  );
  const thumbY = progress * (view - thumbLen);
  // 浮标垂直中心锚定 thumb 中心，并夹在屏内
  const bubbleCenter = Math.min(
    Math.max(thumbY + thumbLen / 2, BUBBLE_H / 2 + 4),
    view - BUBBLE_H / 2 - 4,
  );
  const percent = Math.max(1, Math.floor(progress * 100));

  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-50 transition-opacity duration-200 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* thumb：宽 5、距右缘 4、低饱和半透明，随主题反色 */}
      <div
        className="absolute w-[5px] rounded-full bg-[rgba(0,0,0,0.18)] dark:bg-[rgba(255,255,255,0.22)]"
        style={{ right: EDGE, top: 0, height: thumbLen, transform: `translateY(${thumbY}px)` }}
      />
      {/* 阅读进度浮标：主题化浅色毛玻璃胶囊（浅色=白玻璃灰字，深色=深玻璃浅字），thumb 左侧 */}
      <div
        className="absolute flex h-[22px] items-center rounded-full border border-pal-card-border bg-pal-pill px-2.5 text-[11px] font-medium leading-none text-pal-text-secondary shadow-md backdrop-blur-sm"
        style={{
          right: EDGE + 5 + 6,
          top: 0,
          transform: `translateY(${bubbleCenter - BUBBLE_H / 2}px)`,
        }}
      >
        {percent}%
      </div>
    </div>
  );
}
