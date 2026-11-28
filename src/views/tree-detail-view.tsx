"use client";

import { useRouter } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IcBack } from "@/components/icons/hm-icons";
import { ArticleCard } from "@/components/wan/article-card";
import { ListFooter } from "@/components/wan/list-footer";
import { CenterLoading } from "@/components/wan/page-title";
import { PillTabs } from "@/components/wan/pill-tabs";
import { PullRefresh } from "@/components/wan/pull-refresh";
import { EmptyState, ErrorState } from "@/components/wan/states";
import { useScrollEnd } from "@/hooks/use-scroll-end";
import { apiWanData } from "@/lib/wan/api-client";
import { toArticle, ARTICLE_PAGE_SIZE } from "@/lib/wan/repositories/article";
import {
  articlePageDtoSchema,
} from "@/lib/wan/types";
import type { Article, TreeChapter } from "@/lib/wan/models";
import type { PageData } from "@/hooks/wan-queries";

/*
 * 体系二级详情视图（对应鸿蒙 TreeDetail）：
 * - 顶栏 52 高：玻璃圆钮返回 + 章节名 18px Bold 单行省略
 * - 二级目录胶囊条（样式与项目页一致）
 * - 每个二级目录独立文章分页：切换懒加载、滑走保留滑回不重拉
 *   （TanStack 缓存按 cid 隔离，对应 TreeDetailViewModel 独立实例语义）
 */

export function TreeDetailView({
  chapter,
  initialArticles,
}: {
  chapter: TreeChapter;
  initialArticles?: PageData<Article>;
}) {
  const router = useRouter();
  const t = useTranslations("system");
  // 选中二级目录派生态：未选/失效自动落回第一个（对应 bindCid）
  const [rawSelectedCid, setRawSelectedCid] = useState<number | null>(null);
  const selectedCid =
    rawSelectedCid !== null &&
    chapter.sections.some((section) => section.id === rawSelectedCid)
      ? rawSelectedCid
      : (chapter.sections[0]?.id ?? null);

  const articlesQuery = useInfiniteQuery({
    queryKey: ["wan", "tree-articles", selectedCid],
    queryFn: async ({ pageParam }) => {
      const dto = await apiWanData(
        articlePageDtoSchema,
        `/article/list/${pageParam}/json?cid=${selectedCid}&page_size=${ARTICLE_PAGE_SIZE}`
      );
      return { items: dto.datas.map(toArticle), over: dto.over };
    },
    initialPageParam: 0,
    getNextPageParam: (last, _all, lastPageParam) =>
      last !== undefined && !last.over && last.items.length > 0
        ? lastPageParam + 1
        : undefined,
    enabled: selectedCid !== null,
    initialData:
      initialArticles !== undefined && selectedCid === chapter.sections[0]?.id
        ? { pages: [initialArticles], pageParams: [0] }
        : undefined,
  });

  // 空目录时兜底文案（对应「该目录下暂无子分类」）
  const hasSections = chapter.sections.length > 0;
  const articles = articlesQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const loadMoreRef = useScrollEnd(
    () => void articlesQuery.fetchNextPage(),
    articlesQuery.hasNextPage && !articlesQuery.isFetchingNextPage
  );

  const openWebDetail = (article: Article) => {
    const params = new URLSearchParams({ url: article.link, title: article.title });
    router.push(`/article/web?${params.toString()}`);
  };

  let content: React.ReactNode;
  if (!hasSections) {
    content = <EmptyState hint={t("noSections")} />;
  } else if (selectedCid !== null && articlesQuery.isPending) {
    content = <CenterLoading />;
  } else if (articlesQuery.isError && articles.length === 0) {
    content = (
      <ErrorState error={articlesQuery.error} onRetry={() => articlesQuery.refetch()} />
    );
  } else if (articles.length === 0) {
    content = <EmptyState />;
  } else {
    content = (
      <div className="space-y-2 px-3 pb-2 md:px-4 xl:grid xl:grid-cols-2 xl:gap-2 xl:space-y-0">
        {articles.map((article) => (
          <ArticleCard key={article.id} article={article} onClick={openWebDetail} />
        ))}
      </div>
    );
  }

  return (
    <PullRefresh
      onRefresh={async () => {
        await articlesQuery.refetch();
      }}
      refreshing={articlesQuery.isRefetching}
    >
      {/* 顶栏 52 高：返回圆钮 + 章节名；PC 上内容与正文区对齐 */}
      <div className="mx-auto flex h-[52px] max-w-5xl items-center gap-3 px-4 pt-2">
        <button
          type="button"
          aria-label="back"
          onClick={() => router.back()}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-[0.5px] border-pal-card-border bg-pal-card text-pal-text-primary"
        >
          <IcBack className="h-[18px] w-[18px]" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold text-pal-text-primary">
          {chapter.name}
        </h1>
      </div>

      <div className="mx-auto max-w-5xl xl:px-4">
        {hasSections ? (
          <PillTabs
            items={chapter.sections}
            selectedId={selectedCid}
            onSelect={(id) => setRawSelectedCid(id)}
            className="mt-1"
          />
        ) : null}
        {content}
        {hasSections && articles.length > 0 ? (
          <ListFooter
            loading={articlesQuery.isFetchingNextPage}
            hasMore={Boolean(articlesQuery.hasNextPage)}
          />
        ) : null}
        <div ref={loadMoreRef} className="h-20" />
      </div>
    </PullRefresh>
  );
}
