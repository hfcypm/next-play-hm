"use client";

import { useEffect, useRef } from "react";

/*
 * 触底加载 hook：对应鸿蒙 List.onReachEnd → vm.loadMore()。
 * 返回哨兵 ref，挂到列表末尾元素；进入视口即触发一次（双守卫由调用方
 * 通过 hasNextPage && !isFetchingNextPage 保证，对应鸿蒙 !hasMore || loadingMore）。
 */

export function useScrollEnd(
  onLoadMore: () => void,
  enabled: boolean
): React.RefObject<HTMLDivElement | null> {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onLoadMore);

  // 回调经 ref 转发（在 effect 中赋值，避免渲染期写 ref）
  useEffect(() => {
    callbackRef.current = onLoadMore;
  });

  useEffect(() => {
    const element = sentinelRef.current;
    if (!element || !enabled) {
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
      { rootMargin: "200px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled]);

  return sentinelRef;
}
