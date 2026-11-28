import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** 页面大标题：复刻鸿蒙 26px Bold 样式（体系/我的页顶部固定标题） */
export function PageTitle({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <h1
      className={cn(
        "px-4 pt-3 text-[26px] leading-tight font-bold text-pal-text-primary",
        className
      )}
    >
      {children}
    </h1>
  );
}

/** 居中加载态：对应鸿蒙「LoadingProgress + 加载中…」空列表态 */
export function CenterLoading() {
  const t = useTranslations("common");
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-pal-text-tertiary">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-pal-card-border border-t-pal-accent" />
      <span className="text-sm text-pal-text-tertiary">{t("loading")}</span>
    </div>
  );
}
