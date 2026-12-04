"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { friendlyWanError } from "@/lib/wan/error-message";
import { cn } from "@/lib/utils";

/*
 * 页面级错误态：主文案为 WanError kind 映射的友好提示（随语言切换），
 * 原始错误串作为详细信息小字保留（与鸿蒙 errorMsg 展示策略对齐）。
 */

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  const t = useTranslations();
  const tErrors = useTranslations("errors");

  return (
    <div className={cn("flex flex-col items-center justify-center py-24", className)} role="alert">
      <p className="max-w-sm px-6 text-center text-sm text-pal-text-secondary">
        {friendlyWanError(error, (key) => t(key))}
      </p>
      <p className="mt-1 max-w-sm px-6 text-center text-xs break-all text-pal-text-tertiary">
        {tErrors("detailLabel")}: {error instanceof Error ? error.toString() : String(error ?? "")}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
        {t("common.retry")}
      </Button>
    </div>
  );
}

/** 居中空态占位（列表为空且无错误） */
export function EmptyState({ hint }: { hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-24 text-pal-text-tertiary">
      <span className="text-sm">{hint ?? "—"}</span>
    </div>
  );
}

/**
 * 卡片内错误态（区块级失败）：紧凑一行 + 重试。
 * 手机端居中堆叠；宽屏改成「左信息 + 右按钮」，避免大片空白里孤零零一个小按钮。
 */
export function ErrorCard({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  const t = useTranslations();
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 py-2 text-center sm:flex-row sm:justify-between sm:gap-4 sm:text-left",
        className,
      )}
    >
      <p className="text-sm text-pal-text-secondary">{friendlyWanError(error, (key) => t(key))}</p>
      <Button
        variant="outline"
        onClick={onRetry}
        className="h-9 shrink-0 rounded-full px-5 text-pal-accent hover:bg-pal-muted hover:text-pal-accent"
      >
        {t("common.retry")}
      </Button>
    </div>
  );
}

/** 区块级空态 / 提示：列表为空或未登录时的一行说明（比页面级 EmptyState 更紧凑） */
export function PanelHint({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("py-10 text-center text-sm text-pal-text-tertiary", className)}>{children}</p>
  );
}
