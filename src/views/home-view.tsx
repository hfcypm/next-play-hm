"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IcRefresh } from "@/components/icons/hm-icons";
import { Button } from "@/components/ui/button";
import { ArticleCard } from "@/components/wan/article-card";
import { BannerCarousel } from "@/components/wan/banner-carousel";
import { ListFooter } from "@/components/wan/list-footer";
import { CenterLoading } from "@/components/wan/page-title";
import { PullRefresh } from "@/components/wan/pull-refresh";
import { ErrorState } from "@/components/wan/states";
import { useScrollEnd } from "@/hooks/use-scroll-end";
import { useBanners, useHomeArticles, type PageData } from "@/hooks/wan-queries";
import type { Article, Banner } from "@/lib/wan/models";

/*
 * 博文页视图（对应鸿蒙 HomePage）：Banner + 文章混合流。
 * - 下拉刷新（移动端手势）+ 桌面刷新按钮 → refresh()
 * - 触底加载（useScrollEnd 哨兵 + hasNextPage/isFetchingNextPage 双守卫）
 * - banner 可见性驱动轮播（对应 onScrollIndex 判断）
 * - 文章点击 → WebDetail；banner 保持原版行为不绑点击
 */

export function HomeView({
  initialBanners,
  initialArticles,
}: {
  initialBanners?: Banner[];
  initialArticles?: PageData<Article>;
}) {
  const router = useRouter();
  const bannersQuery = useBanners(initialBanners);
  const articlesQuery = useHomeArticles(initialArticles);

  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [bannerInView, setBannerInView] = useState(true);

  // banner 可见性：滑出视口停轮播（对应鸿蒙 onScrollIndex start===0 判断）
  useEffect(() => {
    const element = bannerRef.current;
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setBannerInView(entry.isIntersecting),
      { threshold: 0.05 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const articles = articlesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const firstLoading =
    articlesQuery.isPending && initialArticles === undefined && articles.length === 0;
  const firstError = articlesQuery.isError && articles.length === 0;

  const loadMoreRef = useScrollEnd(
    () => void articlesQuery.fetchNextPage(),
    articlesQuery.hasNextPage && !articlesQuery.isFetchingNextPage
  );

  const refresh = async () => {
    await Promise.all([bannersQuery.refetch(), articlesQuery.refetch()]);
  };

  const openWebDetail = (article: Article) => {
    const params = new URLSearchParams({ url: article.link, title: article.title });
    router.push(`/article/web?${params.toString()}`);
  };

  if (firstLoading) {
    return <CenterLoading />;
  }
  if (firstError) {
    return (
      <ErrorState error={articlesQuery.error} onRetry={() => articlesQuery.refetch()} />
    );
  }

  return (
    <PullRefresh onRefresh={refresh} refreshing={articlesQuery.isRefetching}>
      {/* 桌面/平板页头：标题 + 刷新（移动端保持原版无标题 1:1） */}
      <div className="hidden items-center justify-between px-4 pt-4 md:flex">
        <h1 className="text-[26px] font-bold text-pal-text-primary">博文</h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label="refresh"
          onClick={() => void refresh()}
        >
          <IcRefresh
            className={`h-5 w-5 text-pal-text-secondary${articlesQuery.isRefetching ? " animate-spin" : ""}`}
          />
        </Button>
      </div>

      <div className="mx-auto max-w-5xl xl:px-4">
        {/* Banner：恒为列表 index 0 */}
        <div ref={bannerRef} className="pt-3 md:pt-4">
          <BannerCarousel banners={bannersQuery.data ?? []} inView={bannerInView} />
        </div>

        {/* 文章流：移动端单列 1:1，桌面端两栏 */}
        <div className="mt-2 space-y-2 px-3 pb-2 md:px-4 xl:grid xl:grid-cols-2 xl:gap-2 xl:space-y-0">
          {articles.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              onClick={openWebDetail}
            />
          ))}
        </div>

        <ListFooter
          loading={articlesQuery.isFetchingNextPage}
          hasMore={Boolean(articlesQuery.hasNextPage)}
        />
        {/* 触底哨兵 + 底栏让位留白（对应鸿蒙 72 高垫底） */}
        <div ref={loadMoreRef} className="h-20" />
      </div>
    </PullRefresh>
  );
}
