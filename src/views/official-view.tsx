"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArticleCard } from "@/components/wan/article-card";
import { ListFooter } from "@/components/wan/list-footer";
import { PageTitle, CenterLoading } from "@/components/wan/page-title";
import { PillTabs } from "@/components/wan/pill-tabs";
import { PullRefresh } from "@/components/wan/pull-refresh";
import { EmptyState, ErrorState } from "@/components/wan/states";
import { useScrollEnd } from "@/hooks/use-scroll-end";
import { useWxArticles, useWxChapters, type PageData } from "@/hooks/wan-queries";
import type { Article, WxChapter } from "@/lib/wan/models";

/*
 * 公众号页视图（原版为占位，按已确认决策补全）：
 * 结构复用项目页模式 —— 公众号分类胶囊条 + 文章分页列表，样式沿用首页文章卡。
 */

export function OfficialView({
  initialChapters,
  initialArticles,
}: {
  initialChapters?: WxChapter[];
  initialArticles?: PageData<Article>;
}) {
  const t = useTranslations();
  const router = useRouter();
  const chaptersQuery = useWxChapters(initialChapters);
  const chapters = chaptersQuery.data ?? [];

  // 选中公众号派生态：未选/失效自动落回第一个
  const [rawSelectedId, setRawSelectedId] = useState<number | null>(null);
  const selectedId =
    rawSelectedId !== null && chapters.some((chapter) => chapter.id === rawSelectedId)
      ? rawSelectedId
      : (chapters[0]?.id ?? null);

  const articlesQuery = useWxArticles(selectedId, initialArticles);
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
  if (selectedId === null && chaptersQuery.isPending) {
    content = <CenterLoading />;
  } else if (chaptersQuery.isError && chapters.length === 0) {
    content = (
      <ErrorState error={chaptersQuery.error} onRetry={() => chaptersQuery.refetch()} />
    );
  } else if (selectedId !== null && articlesQuery.isPending) {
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
        await Promise.all([chaptersQuery.refetch(), articlesQuery.refetch()]);
      }}
      refreshing={articlesQuery.isRefetching}
    >
      <PageTitle className="hidden md:block">{t("official.title")}</PageTitle>
      <div className="mx-auto max-w-5xl xl:px-4">
        <PillTabs
          items={chapters}
          selectedId={selectedId}
          onSelect={(id) => setRawSelectedId(id)}
          className="mt-2"
        />
        {content}
        {selectedId !== null && articles.length > 0 ? (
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
