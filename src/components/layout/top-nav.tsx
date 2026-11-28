"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { TABS_CONFIG } from "@/lib/config/tabs";
import { cn } from "@/lib/utils";
import { SPRING } from "./bottom-bar";

/*
 * 平板顶部导航（768–1279px）：玻璃粘性顶栏 + 胶囊页签，
 * 选中滑块与移动端底栏共用同一弹簧参数。
 */

export function TopNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const t = useTranslations();
  const activeIndex = TABS_CONFIG.findIndex((tab) =>
    tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href)
  );

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-pal-card-border bg-pal-bar backdrop-blur-2xl",
        className
      )}
    >
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-5">
        <Link href="/" className="shrink-0 text-lg font-bold tracking-tight">
          PlayHM
        </Link>
        <nav className="relative flex flex-1 items-center gap-1">
          {TABS_CONFIG.map((tab, index) => {
            const active = index === activeIndex;
            return (
              <Link
                key={tab.page}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="relative rounded-full px-4 py-2 text-sm"
              >
                {active ? (
                  <motion.span
                    layoutId="top-nav-pill"
                    className="absolute inset-0 rounded-full bg-pal-pill shadow-pill"
                    transition={SPRING}
                  />
                ) : null}
                <span
                  className={cn(
                    "relative z-10 transition-colors",
                    active
                      ? "font-medium text-pal-accent"
                      : "text-pal-text-secondary"
                  )}
                >
                  {t(`tabs.${tab.page}`)}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
