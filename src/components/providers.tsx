"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import type { ReactNode } from "react";
import { SkinDecor } from "@/components/skin/skin-decor";
import { SkinProvider } from "@/components/skin/skin-provider";
import { DEFAULT_SKIN, type AppSkin } from "@/lib/config/skins";

/*
 * 全局客户端 Providers。
 * - QueryClient 单例挂在组件状态上（避免 SSR 间共享缓存）；列表页的错误重试/
 *   竞态守卫由 TanStack Query 承担
 * - ThemeProvider 三态（system/light/dark），对应鸿蒙 ThemeManager 的模式语义
 * - SkinProvider 节日皮肤（<html data-skin>）：初始值来自服务端读到的 cookie，
 *   SkinDecor 跟随它渲染装饰层
 */

export function Providers({
  children,
  nonce,
  skin = DEFAULT_SKIN,
}: {
  children: ReactNode;
  nonce?: string;
  skin?: AppSkin;
}) {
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
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SkinProvider initialSkin={skin}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          // next-themes 的防闪烁内联脚本是它自己用 dangerouslySetInnerHTML 渲染的，
          // Next 不会自动给它挂 nonce —— 不传的话 enforce 模式下会被 'strict-dynamic' 拦掉
          nonce={nonce}
        >
          {children}
        </ThemeProvider>
        <SkinDecor />
      </SkinProvider>
    </QueryClientProvider>
  );
}
