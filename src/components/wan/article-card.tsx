"use client";

import { GlassCard } from "./glass-card";
import type { Article } from "@/lib/wan/models";
import { cn } from "@/lib/utils";

/*
 * 文章卡：复刻鸿蒙 ArticleItemView ——
 * padding 14、圆角 16 玻璃卡；「标题 15px Medium 2行省略 → chapter 12px 1行 →
 * 底行 author 11px（左）+ time 11px（右）」，行距 6。
 * 点击行为（WebDetail 跳转）由调用方以 onClick 注入。
 */

export function ArticleCard({
  article,
  onClick,
  className,
}: {
  article: Article;
  onClick?: (article: Article) => void;
  className?: string;
}) {
  const interactive = onClick !== undefined;
  return (
    <GlassCard
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? () => onClick(article) : undefined}
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key === "Enter") {
                onClick?.(article);
              }
            }
          : undefined
      }
      className={cn(
        "block w-full px-3.5 py-3.5 text-left",
        interactive && "cursor-pointer transition-transform active:scale-[0.99]",
        className
      )}
    >
      <p className="line-clamp-2 text-[15px] leading-snug font-medium text-pal-text-primary">
        {article.title}
      </p>
      {article.chapter !== "" ? (
        <p className="mt-1.5 truncate text-xs text-pal-text-secondary">
          {article.chapter}
        </p>
      ) : null}
      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-pal-text-tertiary">
        <span className="min-w-0 flex-1 truncate">{article.author}</span>
        <span className="shrink-0">{article.time}</span>
      </div>
    </GlassCard>
  );
}
