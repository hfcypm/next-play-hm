"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/*
 * 自绘滚动条 + 阅读进度浮标：复刻鸿蒙 ScrollBarIndicatorView 的完整规格 ——
 * - thumb：宽 4、距右缘 3、黑色半透明胶囊 rgba(0,0,0,0.35)，
 *   长度 = 视口/内容比（最小 36），位置随滚动进度
 * - 浮标：thumb 左侧 rgba(17,24,39,0.45) 胶囊，高 22，白字 11 显示 N%
 *   （向下取整、最小 1%），垂直中心锚定 thumb 中心且夹在屏内
 * - 显隐：滚动时出现、停滚 700ms 消失，200ms 透明度过渡；进度 <1% 不显示
 * 滚动源：默认 window，可传容器 ref（对应鸿蒙由 onScroll 逐帧驱动）。
 * 深色主题下 thumb 换白色半透明（内容底为深色时黑色 thumb 不可见，可用性适配）。
 */

const HIDE_DELAY_MS = 700;
const MIN_THUMB = 36;
/** thumb 上限：轨道高度的 20%——按视口/内容比算出的 thumb 普遍偏高，压矮到紧凑水位 */
const MAX_THUMB_RATIO = 0.2;
const EDGE = 3;
const BUBBLE_H = 22;

export function ScrollBarIndicator({
  container,
}: {
  container?: RefObject<HTMLElement | null>;
}) {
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
    const onScroll = () => {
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
    // 初帧经 rAF 读取（避免 effect 内同步 setState）
    const raf = requestAnimationFrame(onScroll);
    const target: HTMLElement | Window = container?.current ?? window;
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (hideTimer.current !== null) {
        window.clearTimeout(hideTimer.current);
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
    Math.round(view * MAX_THUMB_RATIO)
  );
  const thumbY = progress * (view - thumbLen);
  // 浮标垂直中心锚定 thumb 中心，并夹在屏内
  const bubbleCenter = Math.min(
    Math.max(thumbY + thumbLen / 2, BUBBLE_H / 2 + 4),
    view - BUBBLE_H / 2 - 4
  );
  const percent = Math.max(1, Math.floor(progress * 100));

  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-50 transition-opacity duration-200 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* thumb：宽 4、距右缘 3 */}
      <div
        className="absolute w-[4px] rounded-full bg-black/35 dark:bg-white/35"
        style={{ right: EDGE, top: 0, height: thumbLen, transform: `translateY(${thumbY}px)` }}
      />
      {/* 阅读进度浮标：thumb 左侧胶囊 */}
      <div
        className="absolute flex h-[22px] items-center rounded-full bg-[rgba(17,24,39,0.45)] px-2 text-[11px] leading-none text-white"
        style={{ right: EDGE + 4 + 4, top: 0, transform: `translateY(${bubbleCenter - BUBBLE_H / 2}px)` }}
      >
        {percent}%
      </div>
    </div>
  );
}
