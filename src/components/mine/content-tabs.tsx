"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, use, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArticleCard } from "@/components/wan/article-card";
import { GlassCard } from "@/components/wan/glass-card";
import { ErrorCard, PanelHint } from "@/components/wan/states";
import { useCollectArticles, useMyShares } from "@/hooks/mine-queries";
import { useHistory } from "@/hooks/use-history";
import { formatMonthDayTime } from "@/lib/format/time";
import { isNotLoggedInError } from "@/lib/wan/error";
import { friendlyWanError } from "@/lib/wan/error-message";
import type { Article, PageData } from "@/lib/wan/models";
import { linkHostname, webDetailHref } from "@/lib/wan/open-article";
import { SegmentedTabs, type SegmentedTab } from "./segmented-tabs";
import type { Prefetched } from "./types";

/*
 * 「我的」页内容卡（Web 新增）：分段 Tab —— 收藏 / 我的分享 / 足迹。
 *
 * - 收藏与分享是账号数据：RSC 预取首屏（promise）→ use() 在 Suspense 内流式接住 →
 *   hooks 接管后续分页；未登录时只给「登录后同步」引导，绝不白发一次注定 -1001 的请求
 * - 足迹是本地数据（wanandroid 没有浏览记录接口），走 useSyncExternalStore 读 localStorage
 * - Tab 面板按需挂载：切走不卸载缓存（TanStack 按 queryKey 保留），切回不重拉
 * - 面板是「仪表盘预览」而不是整页列表：默认只露 5 条，点「加载更多」每次再放 5 条
 *   （不够时才取下一页）—— 免得几十条内容把下面的设置 / 皮肤 / 退出登录挤到天边
 */

type TabKey = "collect" | "shares" | "history";
type ArticleKind = "collect" | "shares";
type ArticleQuery = ReturnType<typeof useCollectArticles>;

/** 面板默认展示条数 / 每次「加载更多」的步长 */
const PREVIEW_COUNT = 5;

export function MineContentCard({
  authed,
  collect,
  shares,
}: {
  authed: boolean;
  collect: Prefetched<Article>;
  shares: Prefetched<Article>;
}) {
  const t = useTranslations();
  const [tab, setTab] = useState<TabKey>("collect");
  const tabs: SegmentedTab<TabKey>[] = [
    { key: "collect", label: t("mine.tabCollect") },
    { key: "shares", label: t("mine.tabShares") },
    { key: "history", label: t("mine.tabHistory") },
  ];

  return (
    <GlassCard variant="lg" className="mx-4 mt-4 p-4.5">
      <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} />
      <div
        id={`mine-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`mine-tab-${tab}`}
        className="mt-3"
      >
        {tab === "history" ? (
          <HistoryPanel />
        ) : !authed ? (
          <LoginHint />
        ) : (
          <ArticlePanel kind={tab} promise={tab === "collect" ? collect : shares} />
        )}
      </div>
    </GlassCard>
  );
}

// —— 收藏 / 我的分享 ——

function ArticlePanel({ kind, promise }: { kind: ArticleKind; promise: Prefetched<Article> }) {
  return (
    <Suspense fallback={<ArticleListSkeleton />}>
      {promise ? (
        <ArticlePanelWithPrefetch kind={kind} promise={promise} />
      ) : (
        <ArticleList kind={kind} initial={undefined} />
      )}
    </Suspense>
  );
}

function ArticlePanelWithPrefetch({
  kind,
  promise,
}: {
  kind: ArticleKind;
  promise: Promise<PageData<Article> | null>;
}) {
  const initial = use(promise);
  return <ArticleList kind={kind} initial={initial ?? undefined} />;
}

/** 按 kind 选 hooks：拆成两个组件各自调用，避免「条件调用 hook」 */
function ArticleList({ kind, initial }: { kind: ArticleKind; initial?: PageData<Article> }) {
  return kind === "collect" ? <CollectList initial={initial} /> : <SharesList initial={initial} />;
}

function CollectList({ initial }: { initial?: PageData<Article> }) {
  const t = useTranslations();
  const query = useCollectArticles(initial);
  return <ArticleListView query={query} emptyLabel={t("mine.collectEmpty")} />;
}

function SharesList({ initial }: { initial?: PageData<Article> }) {
  const t = useTranslations();
  const query = useMyShares(initial);
  return <ArticleListView query={query} emptyLabel={t("mine.sharesEmpty")} />;
}

function ArticleListView({ query, emptyLabel }: { query: ArticleQuery; emptyLabel: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [visible, setVisible] = useState(PREVIEW_COUNT);
  const articles = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.total;
  const hasMore = visible < articles.length || Boolean(query.hasNextPage);

  // 每次点击多露 PREVIEW_COUNT 条：已加载的还没露完就先放，不够（且还有下一页）才去取
  const loadMore = () => {
    setVisible((current) => current + PREVIEW_COUNT);
    if (visible >= articles.length && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  };

  if (query.isPending) {
    return <ArticleListSkeleton />;
  }
  if (query.isError && articles.length === 0) {
    // 会话失效：给「去登录」，而不是一个注定再次 -1001 的「重试」
    return isNotLoggedInError(query.error) ? (
      <LoginHint />
    ) : (
      <ErrorCard error={query.error} onRetry={() => void query.refetch()} />
    );
  }
  if (articles.length === 0) {
    return <PanelHint>{emptyLabel}</PanelHint>;
  }

  return (
    <div>
      {total !== undefined ? (
        <p className="mb-2 text-xs text-pal-text-tertiary">
          {t("mine.articleTotal", { count: total })}
        </p>
      ) : null}
      {/* 已有旧数据时的失败（刷新失败）：保留列表，上方加一条可重试的提示 */}
      {query.isError ? (
        <div
          role="alert"
          className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-pal-muted px-3 py-2"
        >
          <p className="min-w-0 flex-1 text-xs text-pal-text-secondary">
            {friendlyWanError(query.error, (key) => t(key))}
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void query.refetch()}
            className="shrink-0 text-pal-accent hover:text-pal-accent"
          >
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
      <div className="space-y-2">
        {articles.slice(0, visible).map((article) => (
          <ArticleCard
            key={article.id}
            article={article}
            onClick={(item) => router.push(webDetailHref(item))}
          />
        ))}
      </div>
      {hasMore ? (
        <Button
          variant="ghost"
          disabled={query.isFetchingNextPage}
          onClick={loadMore}
          className="mt-2 h-9 w-full text-pal-accent hover:text-pal-accent"
        >
          {query.isFetchingNextPage ? t("common.loading") : t("mine.loadMore")}
        </Button>
      ) : (
        <p className="py-3 text-center text-xs text-pal-text-tertiary">{t("list.noMore")}</p>
      )}
    </div>
  );
}

// —— 足迹（本地）——

function HistoryPanel() {
  const t = useTranslations();
  const router = useRouter();
  const { entries, ready, clear, remove } = useHistory();
  const [visible, setVisible] = useState(PREVIEW_COUNT);

  // 服务端 / 水合首帧恒为「未就绪」：先画骨架，水合后再读 localStorage
  if (!ready) {
    return <ArticleListSkeleton />;
  }
  if (entries.length === 0) {
    return <PanelHint>{t("mine.historyEmpty")}</PanelHint>;
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-xs text-pal-text-tertiary">
          {t("mine.historyTotal", { count: entries.length })}
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-pal-text-secondary hover:text-pal-accent"
            >
              {t("mine.historyClear")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("mine.historyClear")}</AlertDialogTitle>
              <AlertDialogDescription>{t("mine.historyClearConfirm")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={clear}
                className="bg-pal-accent text-white hover:bg-pal-accent/90"
              >
                {t("common.confirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <ul className="space-y-2">
        {entries.slice(0, visible).map((entry) => (
          <li key={entry.link}>
            <GlassCard className="flex items-center gap-2 px-3.5 py-3">
              <button
                type="button"
                onClick={() => router.push(webDetailHref(entry))}
                className="min-w-0 flex-1 cursor-pointer text-left"
              >
                <p className="line-clamp-2 text-[15px] leading-snug font-medium text-pal-text-primary">
                  {entry.title}
                </p>
                <div className="mt-1.5 flex items-center gap-3 text-[11px] text-pal-text-tertiary">
                  <span className="min-w-0 flex-1 truncate">{linkHostname(entry.link)}</span>
                  <span className="shrink-0">{formatMonthDayTime(entry.visitedAt)}</span>
                </div>
              </button>
              <button
                type="button"
                aria-label={t("mine.historyRemove")}
                onClick={() => remove(entry.link)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-pal-text-tertiary hover:bg-pal-muted hover:text-pal-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </GlassCard>
          </li>
        ))}
      </ul>
      {visible < entries.length ? (
        <Button
          variant="ghost"
          onClick={() => setVisible((current) => current + PREVIEW_COUNT)}
          className="mt-2 h-9 w-full text-pal-accent hover:text-pal-accent"
        >
          {t("mine.loadMore")}
        </Button>
      ) : (
        <p className="py-3 text-center text-xs text-pal-text-tertiary">{t("list.noMore")}</p>
      )}
    </div>
  );
}

// —— 公共小件 ——

/** 未登录 / 会话失效：说明登录后能同步什么，并给一个入口 */
function LoginHint() {
  const t = useTranslations();
  const router = useRouter();
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <p className="text-sm text-pal-text-tertiary">{t("mine.syncHint")}</p>
      <Button
        variant="outline"
        onClick={() => router.push("/login")}
        className="h-9 rounded-full px-5 text-pal-accent hover:bg-pal-muted hover:text-pal-accent"
      >
        {t("mine.goLogin")}
      </Button>
    </div>
  );
}

function ArticleListSkeleton() {
  return (
    <div aria-hidden data-testid="mine-list-skeleton" className="space-y-2">
      {[0, 1, 2].map((key) => (
        <Skeleton key={key} className="h-[84px] w-full rounded-2xl" />
      ))}
    </div>
  );
}
