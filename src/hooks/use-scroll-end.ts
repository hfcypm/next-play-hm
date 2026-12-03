"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * 触底加载 hook：对应鸿蒙 List.onReachEnd → vm.loadMore()。
 * 返回回调 ref，挂到列表末尾的哨兵元素；进入视口即触发一次（双守卫由调用方
 * 通过 hasNextPage && !isFetchingNextPage 保证，对应鸿蒙 !hasMore || loadingMore）。
 *
 * 用回调 ref + state（而非 useRef）：哨兵元素被卸载再挂载（loading/error 态切换、
 * 列表重渲染）时 effect 会重新 observe，不会出现「enabled 没变就永久失联」。
 */

export function useScrollEnd(
  onLoadMore: () => void,
  enabled: boolean,
): React.RefCallback<HTMLDivElement> {
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const callbackRef = useRef(onLoadMore);

  // 回调经 ref 转发（在 effect 中赋值，避免渲染期写 ref）
  useEffect(() => {
    callbackRef.current = onLoadMore;
  });

  useEffect(() => {
    if (sentinel === null || !enabled) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            callbackRef.current();
          }
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, enabled]);

  return useCallback((node: HTMLDivElement | null) => {
    setSentinel(node);
  }, []);
}
