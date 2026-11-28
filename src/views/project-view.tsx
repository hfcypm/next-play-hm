"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useState } from "react";
import { IcRefresh } from "@/components/icons/hm-icons";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/wan/glass-card";
import { ListFooter } from "@/components/wan/list-footer";
import { CenterLoading } from "@/components/wan/page-title";
import { PillTabs } from "@/components/wan/pill-tabs";
import { PullRefresh } from "@/components/wan/pull-refresh";
import { ErrorState, EmptyState } from "@/components/wan/states";
import { useScrollEnd } from "@/hooks/use-scroll-end";
import {
  useProjectArticles,
  useProjectTabs,
  type PageData,
} from "@/hooks/wan-queries";
import type { ProjectItem, ProjectTab } from "@/lib/wan/models";

/*
 * 项目页视图（对应鸿蒙 Project）：分类胶囊条 + 项目分页列表。
 * - loadTabs 自动选中第一个分类（对应 aboutToAppear → loadTabs）
 * - 切分类清列表进 loading（新 queryKey 无缓存 → isPending，竞态天然隔离）
 * - 错误重试区分两级：tabs 为空重拉 tabs；tabs 在手只刷列表（对应原版双态重试）
 * - 项目卡：左封面 96x72 圆角 10 + 右侧标题/摘要/author+time（横向玻璃卡）
 */

export function ProjectView({
  initialTabs,
  initialItems,
}: {
  initialTabs?: ProjectTab[];
  initialItems?: PageData<ProjectItem>;
}) {
  const router = useRouter();
  const tabsQuery = useProjectTabs(initialTabs);
  const tabs = tabsQuery.data ?? [];

  // 选中分类派生态：未选/选中项失效时自动落回第一个（对应 loadTabs 自动选中）
  const [rawSelectedCid, setRawSelectedCid] = useState<number | null>(null);
  const selectedCid =
    rawSelectedCid !== null && tabs.some((tab) => tab.id === rawSelectedCid)
      ? rawSelectedCid
      : (tabs[0]?.id ?? null);

  const itemsQuery = useProjectArticles(selectedCid, initialItems);
  const items = itemsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const loadMoreRef = useScrollEnd(
    () => void itemsQuery.fetchNextPage(),
    itemsQuery.hasNextPage && !itemsQuery.isFetchingNextPage
  );

  const refresh = async () => {
    await tabsQuery.refetch();
  };

  const openWebDetail = (item: ProjectItem) => {
    const params = new URLSearchParams({ url: item.link, title: item.title });
    router.push(`/article/web?${params.toString()}`);
  };

  // 内容区分态渲染：tabs 未就绪/失败、列表加载/失败/空/就绪
  let content: React.ReactNode;
  if (selectedCid === null && tabsQuery.isPending) {
    content = <CenterLoading />;
  } else if (tabsQuery.isError && tabs.length === 0) {
    // tabs 加载失败：整页错误态 → 重拉 tabs（对应原版 tabs 为空的重试）
    content = <ErrorState error={tabsQuery.error} onRetry={() => void refresh()} />;
  } else if (selectedCid !== null && itemsQuery.isPending) {
    // 切分类先清列表进 loading（对应 selectTab 清列表）
    content = <CenterLoading />;
  } else if (itemsQuery.isError && items.length === 0) {
    // tabs 在手但列表失败：仅列表错误态 → 重刷列表（对应原版第二种重试）
    content = (
      <ErrorState error={itemsQuery.error} onRetry={() => itemsQuery.refetch()} />
    );
  } else if (items.length === 0) {
    content = <EmptyState />;
  } else {
    content = (
      <div className="space-y-2 px-3 pb-2 md:px-4 xl:grid xl:grid-cols-2 xl:gap-2 xl:space-y-0">
        {items.map((item) => (
          <ProjectCard key={item.id} item={item} onClick={openWebDetail} />
        ))}
      </div>
    );
  }

  return (
    <PullRefresh
      onRefresh={async () => {
        await Promise.all([tabsQuery.refetch(), itemsQuery.refetch()]);
      }}
      refreshing={itemsQuery.isRefetching}
    >
      <div className="hidden items-center justify-between px-4 pt-4 md:flex">
        <h1 className="text-[26px] font-bold text-pal-text-primary">项目</h1>
        <Button variant="ghost" size="icon" aria-label="refresh" onClick={() => void refresh()}>
          <IcRefresh
            className={`h-5 w-5 text-pal-text-secondary${itemsQuery.isRefetching ? " animate-spin" : ""}`}
          />
        </Button>
      </div>

      <div className="mx-auto max-w-5xl xl:px-4">
        <PillTabs
          items={tabs}
          selectedId={selectedCid}
          onSelect={(id) => setRawSelectedCid(id)}
          className="md:mt-2"
        />
        {content}
        {selectedCid !== null && items.length > 0 ? (
          <ListFooter
            loading={itemsQuery.isFetchingNextPage}
            hasMore={Boolean(itemsQuery.hasNextPage)}
          />
        ) : null}
        <div ref={loadMoreRef} className="h-20" />
      </div>
    </PullRefresh>
  );
}

/** 项目卡：复刻鸿蒙 ProjectItemView（封面 96x72 圆角 10 + 横向文字区） */
function ProjectCard({
  item,
  onClick,
}: {
  item: ProjectItem;
  onClick: (item: ProjectItem) => void;
}) {
  return (
    <GlassCard
      role="button"
      tabIndex={0}
      onClick={() => onClick(item)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          onClick(item);
        }
      }}
      className="flex w-full cursor-pointer gap-3 p-3 transition-transform active:scale-[0.99]"
    >
      <div className="relative h-[72px] w-24 shrink-0 overflow-hidden rounded-[10px] bg-[#E8ECF2] dark:bg-[rgba(255,255,255,0.08)]">
        {item.cover !== "" ? (
          <Image
            src={item.cover}
            alt={item.title}
            fill
            unoptimized
            sizes="96px"
            className="object-cover"
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm leading-snug font-medium text-pal-text-primary">
          {item.title}
        </p>
        <p className="mt-1 line-clamp-2 text-xs text-pal-text-secondary">
          {item.desc}
        </p>
        <div className="mt-1 flex items-center gap-3 text-[11px] text-pal-text-tertiary">
          <span className="min-w-0 flex-1 truncate">{item.author}</span>
          <span className="shrink-0">{item.time}</span>
        </div>
      </div>
    </GlassCard>
  );
}
