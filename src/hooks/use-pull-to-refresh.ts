"use client";

import { useRef, useState } from "react";

/*
 * 移动端下拉刷新手势：对应鸿蒙 Refresh 组件（$$isRefreshing 双向绑定语义）。
 * 触摸向下拖拽且页面已在顶部时进入刷新位（阻尼 0.5，最大 80px），
 * 松手超过阈值触发 onRefresh；完成后由调用方把 refreshing 置回 false。
 * 仅触屏设备生效（桌面端由页面头部的刷新按钮承担）。
 *
 * 「是否在顶部」读 window.scrollY：滚动容器是文档本身，容器 div 的 scrollTop
 * 恒为 0（上一版读 currentTarget.scrollTop，导致页面滚到一半下拉也会触发刷新）。
 * 原生下拉刷新由 globals.css 的 html { overscroll-behavior: none } 关闭，避免双重触发。
 */

const THRESHOLD = 64;
const MAX_PULL = 80;

export function usePullToRefresh(onRefresh: () => Promise<void> | void, refreshing: boolean) {
  const [pullDistance, setPullDistance] = useState(0);
  const startY = useRef<number | null>(null);
  const atTop = useRef(true);

  const onTouchStart = (event: React.TouchEvent) => {
    if (refreshing) {
      return;
    }
    startY.current = event.touches[0]?.clientY ?? null;
    atTop.current = window.scrollY <= 0;
  };

  const onTouchMove = (event: React.TouchEvent) => {
    if (startY.current === null || refreshing) {
      return;
    }
    const delta = (event.touches[0]?.clientY ?? 0) - startY.current;
    // 手势中途页面又被滚离顶部（浏览器回弹等）→ 取消刷新位
    if (window.scrollY > 0) {
      atTop.current = false;
    }
    if (atTop.current && delta > 0) {
      // 阻尼 + 上限，模拟鸿蒙 Refresh 的跟手回弹前段
      setPullDistance(Math.min((delta * 0.5) | 0, MAX_PULL));
    } else if (pullDistance !== 0) {
      setPullDistance(0);
    }
  };

  const onTouchEnd = () => {
    const shouldRefresh = pullDistance >= THRESHOLD;
    startY.current = null;
    setPullDistance(0);
    if (shouldRefresh) {
      void onRefresh();
    }
  };

  return {
    pullDistance,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}
