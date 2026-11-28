"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
 * 页面级错误态：复刻鸿蒙「居中错误文案 + 重试按钮」；
 * 文案直接展示 WanError.toString()（与鸿蒙 errorMsg 展示策略一致）。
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
  const t = useTranslations("common");
  const message =
    error instanceof Error ? error.toString() : String(error ?? "");
  return (
    <div
      className={cn("flex flex-col items-center justify-center py-24", className)}
      role="alert"
    >
      <p className="max-w-sm px-6 text-center text-sm break-all text-pal-text-secondary">
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
        {t("retry")}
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
