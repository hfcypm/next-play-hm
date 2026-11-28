"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import type { ReactNode } from "react";

/*
 * 全局客户端 Providers。
 * - QueryClient 单例挂在组件状态上（避免 SSR 间共享缓存）；列表页的错误重试/
 *   竞态守卫由 TanStack Query 承担
 * - ThemeProvider 三态（system/light/dark），对应鸿蒙 ThemeManager 的模式语义
 */

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // 列表数据保持新鲜由页面显式 refetch（下拉刷新/切 Tab），不做窗口聚焦重拉
            refetchOnWindowFocus: false,
            retry: 1,
            staleTime: 30_000,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        {children}
      </ThemeProvider>
    </QueryClientProvider>
  );
}
