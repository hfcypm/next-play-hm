"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LiquidTabBar, type LiquidTabItem } from "@/components/liquid-glass/liquid-tab-bar";
import { TABS_CONFIG, tabIcon, type TabItemConfig } from "@/lib/config/tabs";

/*
 * 移动端悬浮底栏：1:1 复刻鸿蒙 PlayHM.BottomBarBuild 的布局（距左右 20、距底 12、高 60、圆角胶囊），
 * 材质换成 iOS 26 的液态玻璃（折射 / 高光 / 色调自适应 / 滚动收缩），选中指示器为弹簧流体动画。
 * 通用控件在 components/liquid-glass/liquid-tab-bar.tsx。
 */

/** 弹簧参数：对应鸿蒙 springMotion(0.3, 0.6) 的手感（顶部导航的胶囊仍在用） */
export const SPRING = { type: "spring" as const, stiffness: 300, damping: 26, mass: 1 };

export function BottomBar({ className }: { className?: string }) {
  const pathname = usePathname();
  const t = useTranslations();

  const items: LiquidTabItem[] = useMemo(
    () =>
      TABS_CONFIG.map((tab) => ({
        key: tab.page,
        href: tab.href,
        label: t(`tabs.${tab.page}`),
        icon: tabIcon(tab.icon),
        active: isActiveTab(tab, pathname),
      })),
    [pathname, t],
  );

  return (
    <LiquidTabBar
      items={items}
      ariaLabel={t("tabs.home")}
      resetKey={pathname}
      className={className}
    />
  );
}

function isActiveTab(tab: TabItemConfig, pathname: string): boolean {
  return tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
}

/** 当前激活页签下标：home 精确匹配 "/"，其余前缀匹配 */
export function activeTabIndex(pathname: string): number {
  return TABS_CONFIG.findIndex((tab) => isActiveTab(tab, pathname));
}
