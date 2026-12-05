"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * 滚动时收缩 / 展开（iOS 26 标签栏的「最小化」行为）：
 * - 连续向下滚超过 threshold → 收缩；连续向上滚超过 threshold → 展开
 * - 回到页面顶部附近（≤ topOffset）强制展开
 * - resetKey 变化（一般是路由切换）回到展开态
 *
 * 监听的是 window 滚动（本项目滚动容器就是文档本身），passive + rAF 节流：
 * 一次滚动事件最多触发一次状态计算，滚动过程中不触发 React 重渲染之外的任何开销。
 */

export interface ScrollCollapseOptions {
  /** 是否启用；关闭时恒为展开 */
  enabled?: boolean;
  /** 连续同向滚动超过这么多像素才切换（过滤抖动） */
  threshold?: number;
  /** 距顶部小于等于这个值时强制展开 */
  topOffset?: number;
  /** 变化时回到展开态（一般是路由 pathname） */
  resetKey?: string;
}

export function useScrollCollapse({
  enabled = true,
  threshold = 32,
  topOffset = 16,
  resetKey,
}: ScrollCollapseOptions = {}): readonly [boolean, (collapsed: boolean) => void] {
  const [collapsed, setCollapsed] = useState(false);
  // 滚动回调里读写的可变状态：上一次 scrollY、同向累计位移、当前是否已收缩、rAF 句柄
  const stateRef = useRef({ lastY: 0, travel: 0, collapsed: false, frame: 0 });

  const apply = useCallback((next: boolean) => {
    const state = stateRef.current;
    state.travel = 0;
    if (state.collapsed === next) {
      return;
    }
    state.collapsed = next;
    setCollapsed(next);
  }, []);

  useEffect(() => {
    if (!enabled) {
      apply(false);
      return;
    }
    const state = stateRef.current;
    state.lastY = window.scrollY;
    state.travel = 0;

    const onScroll = () => {
      if (state.frame !== 0) {
        return;
      }
      state.frame = window.requestAnimationFrame(() => {
        state.frame = 0;
        const y = window.scrollY;
        const delta = y - state.lastY;
        state.lastY = y;
        if (y <= topOffset) {
          apply(false);
          return;
        }
        if (delta === 0) {
          return;
        }
        // 方向反转时重新累计，避免「下 20 上 20」的抖动来回切换
        state.travel = delta > 0 === state.travel > 0 ? state.travel + delta : delta;
        if (!state.collapsed && state.travel > threshold) {
          apply(true);
        } else if (state.collapsed && state.travel < -threshold) {
          apply(false);
        }
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (state.frame !== 0) {
        window.cancelAnimationFrame(state.frame);
        state.frame = 0;
      }
    };
  }, [enabled, threshold, topOffset, apply]);

  useEffect(() => {
    stateRef.current.lastY = typeof window === "undefined" ? 0 : window.scrollY;
    apply(false);
  }, [resetKey, apply]);

  return [collapsed, apply] as const;
}
