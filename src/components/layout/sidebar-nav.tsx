"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { TABS_CONFIG, tabIcon } from "@/lib/config/tabs";
import { cn } from "@/lib/utils";

/*
 * 桌面侧边栏导航（≥1280px）：固定左侧栏 + 垂直页签，
 * 内容区经 AppShell 的 xl:pl 预留栏宽。
 */

export const SIDEBAR_WIDTH = 220;

export function SidebarNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const t = useTranslations();
  const activeIndex = TABS_CONFIG.findIndex((tab) =>
    tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href),
  );

  return (
    <aside
      style={{ width: SIDEBAR_WIDTH }}
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-pal-card-border bg-pal-bar/60 backdrop-blur-2xl",
        className,
      )}
    >
      <div className="px-6 pt-7 pb-6">
        <Link href="/" className="text-xl font-bold tracking-tight">
          PlayHM
        </Link>
        <p className="mt-1 text-xs text-pal-text-tertiary">WanAndroid Client</p>
      </div>
      <nav className="flex flex-col gap-1 px-3">
        {TABS_CONFIG.map((tab, index) => {
          const Icon = tabIcon(tab.icon);
          const active = index === activeIndex;
          return (
            <Link
              key={tab.page}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm transition-colors",
                active
                  ? "bg-pal-pill font-medium text-pal-accent shadow-pill"
                  : "text-pal-text-secondary hover:bg-pal-card hover:text-pal-text-primary",
              )}
            >
              {Icon ? <Icon className="h-5 w-5 shrink-0" /> : null}
              {t(`tabs.${tab.page}`)}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-1.5 px-6 pb-6 text-xs text-pal-text-tertiary">
        {/* Web 新增：数据来源官网署名入口（对应页脚 © 位置，新标签页外跳） */}
        <a
          href="https://www.wanandroid.com/"
          target="_blank"
          rel="noreferrer noopener"
          className="block transition-colors hover:text-pal-text-primary"
        >
          {t("common.officialSite")} ↗
        </a>
        <p>© 2026 PlayHM</p>
      </div>
    </aside>
  );
}
