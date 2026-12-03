"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { friendlyWanError } from "@/lib/wan/error-message";

/*
 * 错误边界卡片：根级 error.tsx 与 (main)/error.tsx 共用。
 * 主题化玻璃卡 + 友好文案 + 重试，替代 Next 默认错误页。
 * digest 可作为接 Sentry 的关联 ID（当前仅展示）。
 */
export function ErrorBoundaryCard({
  error,
  reset,
  className,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  className?: string;
}) {
  const t = useTranslations();
  const tErrors = useTranslations("errors");

  // 配置了 NEXT_PUBLIC_SENTRY_DSN 才加载 SDK 上报（动态分包，未配置零成本）
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN === undefined) {
      return;
    }
    void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error));
  }, [error]);

  return (
    <div className={`flex min-h-[60vh] items-center justify-center px-4 ${className ?? ""}`}>
      <div className="w-full max-w-sm rounded-[20px] border-[0.5px] border-pal-card-border bg-pal-card p-6 text-center shadow-glass-lg">
        <h2 className="text-lg font-bold text-pal-text-primary">{tErrors("boundaryTitle")}</h2>
        <p className="mt-2 text-sm text-pal-text-secondary">{tErrors("boundaryHint")}</p>
        <p className="mt-3 text-xs break-all text-pal-text-tertiary">
          {friendlyWanError(error, (key) => t(key))}
        </p>
        {error.digest ? (
          <p className="mt-1 text-[11px] text-pal-text-tertiary">digest: {error.digest}</p>
        ) : null}
        <Button
          onClick={reset}
          className="mt-5 cursor-pointer rounded-full bg-pal-accent px-6 text-white hover:bg-pal-accent/90"
        >
          {t("common.retry")}
        </Button>
      </div>
    </div>
  );
}
