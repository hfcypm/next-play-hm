"use client";

import { createElement } from "react";
import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { TABS_CONFIG, tabIcon, type TabItemConfig } from "@/lib/config/tabs";
import { cn } from "@/lib/utils";

/*
 * 移动端悬浮毛玻璃底栏：复刻鸿蒙 PlayHM.BottomBarBuild 的 1:1 视觉。
 * - 距屏左右 20、距底 12 悬浮；高 60、圆角 30、内边距 6
 * - 磨砂背景 + 0.5px 高光描边 + 上投影（对应 BlurStyle.COMPONENT_REGULAR）
 * - 选中滑块为亮玻璃胶囊，弹簧平移（对应 springMotion(0.3, 0.6)；
 *   motion 的 x 用自身宽度百分比表达槽位位移，无需实测栏宽）
 * - 图标选中放大 1.1 倍并染 accent 色
 */

/** 弹簧参数：对应鸿蒙 springMotion(0.3, 0.6) 的手感（底栏滑块/顶部胶囊共用） */
export const SPRING = { type: "spring" as const, stiffness: 300, damping: 26, mass: 1 };

export function BottomBar({ className }: { className?: string }) {
  const pathname = usePathname();
  const t = useTranslations();
  const activeIndex = activeTabIndex(pathname);

  return (
    <nav
      aria-label={t("tabs.home")}
      className={cn(
        "fixed inset-x-5 bottom-3 z-50 rounded-full border-[0.5px] border-pal-bar-border bg-pal-bar p-1.5 shadow-bar backdrop-blur-2xl",
        className
      )}
    >
      <div className="relative flex h-[48px] items-stretch">
        {/* 选中滑块：宽 20%（5 槽均分），x 按 100% 步进弹簧平移 */}
        <motion.div
          aria-hidden
          className="absolute top-0 left-0 h-full w-1/5 rounded-full bg-pal-pill shadow-pill"
          animate={{ x: `${activeIndex * 100}%` }}
          transition={SPRING}
        />
        {TABS_CONFIG.map((tab, index) => (
          <BottomTabButton
            key={tab.page}
            tab={tab}
            active={index === activeIndex}
          />
        ))}
      </div>
    </nav>
  );
}

function BottomTabButton({
  tab,
  active,
}: {
  tab: TabItemConfig;
  active: boolean;
}) {
  const t = useTranslations();
  const Icon = tabIcon(tab.icon);
  const label = t(`tabs.${tab.page}`);

  return (
    <Link
      href={tab.href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className="relative z-10 flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5"
    >
      {Icon
        ? createElement(Icon, {
            className: cn(
              "h-5 w-5 transition-[color,transform] duration-200",
              active ? "scale-110 text-pal-accent" : "text-pal-idle"
            ),
          })
        : null}
      <span
        className={cn(
          "max-w-full truncate text-[10px] leading-none transition-colors duration-200",
          active ? "font-medium text-pal-accent" : "text-pal-idle"
        )}
      >
        {label}
      </span>
    </Link>
  );
}

/** 当前激活页签下标：home 精确匹配 "/"，其余前缀匹配 */
export function activeTabIndex(pathname: string): number {
  return TABS_CONFIG.findIndex((tab) =>
    tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href)
  );
}
