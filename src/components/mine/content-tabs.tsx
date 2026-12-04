"use client";

import { HeartOff, Search, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, use, useState, type FormEvent, type ReactNode } from "react";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ArticleCard } from "@/components/wan/article-card";
import { GlassCard } from "@/components/wan/glass-card";
import { ErrorCard, PanelHint } from "@/components/wan/states";
import {
  useAddShare,
  useCollectArticles,
  useDeleteShare,
  useMyShares,
  useUncollect,
} from "@/hooks/mine-queries";
import { useHistory } from "@/hooks/use-history";
import { formatMonthDayTime } from "@/lib/format/time";
import { isNotLoggedInError } from "@/lib/wan/error";
import { friendlyWanError } from "@/lib/wan/error-message";
import type { Article, CollectArticle, PageData } from "@/lib/wan/models";
import { linkHostname, normalizeHttpLink, webDetailHref } from "@/lib/wan/open-article";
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
 * - 收藏可按关键词筛选已加载的条目、取消收藏；分享可新增 / 删除 —— 写操作都经二次确认，
 *   成功后失效对应列表重新拉取（服务端才是真相），失败用 toast 提示
 */

type TabKey = "collect" | "shares" | "history";

/** 面板默认展示条数 / 每次「加载更多」的步长 */
const PREVIEW_COUNT = 5;

/** 列表 hook 的结构化视图：只声明面板真正用到的字段，两个 hook 的返回类型都满足 */
interface ArticleListQuery<T extends Article> {
  data: { pages: PageData<T>[]; pageParams: unknown[] } | undefined;
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
}

export function MineContentCard({
  authed,
  collect,
  shares,
}: {
  authed: boolean;
  collect: Prefetched<CollectArticle>;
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
        ) : tab === "collect" ? (
          <CollectPanel promise={collect} />
        ) : (
          <SharesPanel promise={shares} />
        )}
      </div>
    </GlassCard>
  );
}

// —— 收藏 / 我的分享 ——
// 两个面板各自一套 Suspense + use(promise)：类型各自闭合，不需要把两种分页数据互相断言

function CollectPanel({ promise }: { promise: Prefetched<CollectArticle> }) {
  return (
    <Suspense fallback={<ArticleListSkeleton />}>
      {promise ? <CollectWithPrefetch promise={promise} /> : <CollectList initial={undefined} />}
    </Suspense>
  );
}

function CollectWithPrefetch({ promise }: { promise: Promise<PageData<CollectArticle> | null> }) {
  const initial = use(promise);
  return <CollectList initial={initial ?? undefined} />;
}

function SharesPanel({ promise }: { promise: Prefetched<Article> }) {
  return (
    <Suspense fallback={<ArticleListSkeleton />}>
      {promise ? <SharesWithPrefetch promise={promise} /> : <SharesList initial={undefined} />}
    </Suspense>
  );
}

function SharesWithPrefetch({ promise }: { promise: Promise<PageData<Article> | null> }) {
  const initial = use(promise);
  return <SharesList initial={initial ?? undefined} />;
}

function CollectList({ initial }: { initial?: PageData<CollectArticle> }) {
  const t = useTranslations();
  const query = useCollectArticles(initial);
  const uncollect = useUncollect();
  const [pending, setPending] = useState<CollectArticle | null>(null);

  return (
    <>
      <ArticleListView
        query={query}
        emptyLabel={t("mine.collectEmpty")}
        searchable
        renderAction={(article) => (
          <RowAction label={t("mine.uncollect")} onClick={() => setPending(article)}>
            <HeartOff className="h-4 w-4" />
          </RowAction>
        )}
      />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
          }
        }}
        title={t("mine.uncollect")}
        description={t("mine.uncollectConfirm")}
        onConfirm={() => {
          if (pending !== null) {
            uncollect.mutate({ id: pending.id, originId: pending.originId });
          }
        }}
      />
    </>
  );
}

function SharesList({ initial }: { initial?: PageData<Article> }) {
  const t = useTranslations();
  const query = useMyShares(initial);
  const remove = useDeleteShare();
  const [pending, setPending] = useState<Article | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <>
      <ArticleListView
        query={query}
        emptyLabel={t("mine.sharesEmpty")}
        headerExtra={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAdding(true)}
            className="h-7 px-2 text-pal-accent hover:text-pal-accent"
          >
            {t("mine.shareAdd")}
          </Button>
        }
        renderAction={(article) => (
          <RowAction label={t("mine.shareDelete")} onClick={() => setPending(article)}>
            <Trash2 className="h-4 w-4" />
          </RowAction>
        )}
      />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
          }
        }}
        title={t("mine.shareDelete")}
        description={t("mine.shareDeleteConfirm")}
        onConfirm={() => {
          if (pending !== null) {
            remove.mutate({ id: pending.id });
          }
        }}
      />
      <ShareDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}

/** 关键词命中标题 / 作者 / 章节（不区分大小写） */
function matchesKeyword(article: Article, keyword: string): boolean {
  const needle = keyword.toLowerCase();
  return [article.title, article.author, article.chapter].some((field) =>
    field.toLowerCase().includes(needle),
  );
}

function ArticleListView<T extends Article>({
  query,
  emptyLabel,
  searchable = false,
  headerExtra,
  renderAction,
}: {
  query: ArticleListQuery<T>;
  emptyLabel: string;
  searchable?: boolean;
  headerExtra?: ReactNode;
  renderAction?: (article: T) => ReactNode;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [visible, setVisible] = useState(PREVIEW_COUNT);
  const [keyword, setKeyword] = useState("");
  const articles = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.total;
  const needle = keyword.trim();
  const filtered =
    needle === "" ? articles : articles.filter((article) => matchesKeyword(article, needle));
  const hasMore = visible < filtered.length || Boolean(query.hasNextPage);

  // 每次点击多露 PREVIEW_COUNT 条：已加载的还没露完就先放，不够（且还有下一页）才去取
  const loadMore = () => {
    setVisible((current) => current + PREVIEW_COUNT);
    if (visible >= filtered.length && query.hasNextPage && !query.isFetchingNextPage) {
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

  const countLabel =
    needle === ""
      ? total !== undefined
        ? t("mine.articleTotal", { count: total })
        : null
      : t("mine.collectFilterResult", { count: filtered.length, loaded: articles.length });

  return (
    <div>
      {countLabel !== null || headerExtra !== undefined ? (
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-xs text-pal-text-tertiary">{countLabel}</p>
          {headerExtra}
        </div>
      ) : null}
      {searchable && articles.length > 0 ? (
        <SearchField value={keyword} onChange={setKeyword} />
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
      {articles.length === 0 ? (
        <PanelHint>{emptyLabel}</PanelHint>
      ) : filtered.length === 0 ? (
        <PanelHint>{t("mine.collectFilterEmpty")}</PanelHint>
      ) : (
        <div className="space-y-2">
          {filtered.slice(0, visible).map((article) => (
            <div key={article.id} className="flex items-stretch gap-1">
              <ArticleCard
                article={article}
                onClick={(item) => router.push(webDetailHref(item))}
                className="min-w-0 flex-1"
              />
              {renderAction?.(article)}
            </div>
          ))}
        </div>
      )}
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

/** 筛选框：只过滤已加载到浏览器的条目，不回源 */
function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations();
  const label = t("mine.collectFilterPlaceholder");
  return (
    <div className="relative mb-2">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pal-text-tertiary" />
      <Input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        className="h-9 rounded-full pr-9 pl-9"
      />
      {value !== "" ? (
        <button
          type="button"
          aria-label={t("mine.collectFilterClear")}
          onClick={() => onChange("")}
          className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-pal-text-tertiary hover:bg-pal-muted hover:text-pal-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

/** 行内操作按钮：与文章卡并排（不是嵌套在可点击的卡片里，避免嵌套交互元素） */
function RowAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl text-pal-text-tertiary transition-colors hover:bg-pal-muted hover:text-pal-accent"
    >
      {children}
    </button>
  );
}

/** 破坏性操作的二次确认（取消收藏 / 删除分享）：确认即关闭，结果由 toast 告知 */
function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  const t = useTranslations();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-pal-accent text-white hover:bg-pal-accent/90"
          >
            {t("common.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** 新增分享：标题 + http(s) 链接；提交成功后清空并关闭，列表由 mutation 失效后重拉 */
function ShareDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations();
  const add = useAddShare();
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const trimmedTitle = title.trim();
  const normalizedLink = normalizeHttpLink(link);
  const titleError = trimmedTitle === "" ? t("mine.shareTitleRequired") : null;
  const linkError = normalizedLink === null ? t("mine.shareLinkInvalid") : null;
  const showErrors = submitted;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (titleError !== null || linkError !== null || normalizedLink === null) {
      return;
    }
    add.mutate(
      { title: trimmedTitle, link: normalizedLink },
      {
        onSuccess: () => {
          setTitle("");
          setLink("");
          setSubmitted(false);
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("mine.shareAddTitle")}</DialogTitle>
          <DialogDescription>{t("mine.shareAddHint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="share-title">{t("mine.shareTitleLabel")}</Label>
            <Input
              id="share-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t("mine.shareTitlePlaceholder")}
              aria-invalid={showErrors && titleError !== null}
              className="h-9"
            />
            {showErrors && titleError !== null ? (
              <p className="text-xs text-destructive">{titleError}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="share-link">{t("mine.shareLinkLabel")}</Label>
            <Input
              id="share-link"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder={t("mine.shareLinkPlaceholder")}
              inputMode="url"
              aria-invalid={showErrors && linkError !== null}
              className="h-9"
            />
            {showErrors && linkError !== null ? (
              <p className="text-xs text-destructive">{linkError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("common.cancel")}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={add.isPending}
              className="bg-pal-accent text-white hover:bg-pal-accent/90"
            >
              {add.isPending ? t("common.loading") : t("mine.shareSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
