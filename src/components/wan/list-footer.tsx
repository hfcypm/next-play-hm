"use client";

import { useTranslations } from "next-intl";

/*
 * 列表页脚三态：复刻鸿蒙 48 高 footer 槽位原位切换 ——
 * 加载中（spinner + 文案）/「— 已经到底了 —」/ 空置。
 */

export interface ListFooterProps {
  loading: boolean;
  hasMore: boolean;
  /** 列表为空时整个页脚不渲染（空态由页面级组件负责） */
  visible?: boolean;
}

export function ListFooter({ loading, hasMore, visible = true }: ListFooterProps) {
  const t = useTranslations();
  if (!visible) {
    return null;
  }
  if (loading) {
    return (
      <div className="flex h-12 items-center justify-center gap-2 text-pal-text-tertiary">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-pal-card-border border-t-pal-accent" />
        <span className="text-xs">{t("common.loading")}</span>
      </div>
    );
  }
  if (!hasMore) {
    return (
      <div className="flex h-12 items-center justify-center text-xs text-pal-text-tertiary">
        {t("list.noMore")}
      </div>
    );
  }
  return <div className="h-12" />;
}
