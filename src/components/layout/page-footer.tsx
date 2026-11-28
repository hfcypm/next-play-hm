"use client";

import { useTranslations } from "next-intl";

/*
 * 页面底部公共页脚：官网署名 + 版权（Web 新增，鸿蒙原版无）。
 * 位于 AppShell 内容区尾部，随内容滚动到页面最底；全屏二级页不渲染。
 */

export function PageFooter() {
  const t = useTranslations();

  return (
    <footer className="pt-10 pb-6 text-center text-xs text-pal-text-tertiary">
      <a
        href="https://www.wanandroid.com/"
        target="_blank"
        rel="noreferrer noopener"
        className="transition-colors hover:text-pal-text-primary"
      >
        {t("common.officialSite")} ↗
      </a>
      <p className="mt-1.5">© 2026 PlayHM · {t("common.studyOnly")}</p>
    </footer>
  );
}
