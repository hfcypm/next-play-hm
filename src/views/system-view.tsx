"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { IcRefresh } from "@/components/icons/hm-icons";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/wan/glass-card";
import { PageTitle, CenterLoading } from "@/components/wan/page-title";
import { PullRefresh } from "@/components/wan/pull-refresh";
import { EmptyState, ErrorState } from "@/components/wan/states";
import { useTrees } from "@/hooks/wan-queries";
import type { TreeChapter } from "@/lib/wan/models";

/*
 * 体系页视图（对应鸿蒙 System）：两列宫格大玻璃卡（桌面三列）。
 * 卡片：「目录名 16px Bold 2行 + 二级数量大字 24px accent」+ 二级目录名
 * 「 · 」串联最多 3 行；空目录该行消失（对应原版）。
 * 点击 → /tree/[chapterId]（体系二级详情）。
 */

export function SystemView({ initialChapters }: { initialChapters?: TreeChapter[] }) {
  const t = useTranslations();
  const router = useRouter();
  const treesQuery = useTrees(initialChapters);
  const chapters = treesQuery.data ?? [];

  if (treesQuery.isPending) {
    return (
      <>
        <PageTitle>{t("system.title")}</PageTitle>
        <CenterLoading />
      </>
    );
  }
  if (treesQuery.isError && chapters.length === 0) {
    return (
      <>
        <PageTitle>{t("system.title")}</PageTitle>
        <ErrorState error={treesQuery.error} onRetry={() => treesQuery.refetch()} />
      </>
    );
  }

  return (
    <PullRefresh
      onRefresh={async () => {
        await treesQuery.refetch();
      }}
      refreshing={treesQuery.isRefetching}
    >
      <div className="mx-auto max-w-5xl">
        <div className="flex items-start justify-between pr-4">
          <PageTitle>{t("system.title")}</PageTitle>
          <Button
            variant="ghost"
            size="icon"
            aria-label="refresh"
            className="mt-3"
            onClick={() => void treesQuery.refetch()}
          >
            <IcRefresh
              className={`h-5 w-5 text-pal-text-secondary${treesQuery.isRefetching ? " animate-spin" : ""}`}
            />
          </Button>
        </div>

        {chapters.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-2 gap-3 px-4 pt-3 pb-8 lg:grid-cols-3">
            {chapters.map((chapter) => (
              <SystemCard
                key={chapter.id}
                chapter={chapter}
                onClick={() => router.push(`/tree/${chapter.id}`)}
              />
            ))}
          </div>
        )}
      </div>
    </PullRefresh>
  );
}

/** 体系卡：复刻鸿蒙 TreeChapterCard（padding 16、minHeight 108、圆角 20 大玻璃卡） */
function SystemCard({
  chapter,
  onClick,
}: {
  chapter: TreeChapter;
  onClick: () => void;
}) {
  const sectionNames = chapter.sections.map((section) => section.name);
  return (
    <GlassCard
      variant="lg"
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          onClick();
        }
      }}
      className="flex min-h-[108px] cursor-pointer flex-col gap-2 p-4 transition-transform active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-base leading-tight font-bold text-pal-text-primary">
          {chapter.name}
        </p>
        <span className="shrink-0 text-2xl leading-none font-bold text-pal-accent">
          {chapter.sections.length}
        </span>
      </div>
      {sectionNames.length > 0 ? (
        <p className="line-clamp-3 text-xs text-pal-text-secondary">
          {sectionNames.join(" · ")}
        </p>
      ) : null}
    </GlassCard>
  );
}
