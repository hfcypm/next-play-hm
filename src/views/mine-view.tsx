"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { toast } from "sonner";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GlassCard } from "@/components/wan/glass-card";
import { CoinSection } from "@/components/mine/coin-card";
import { MineContentCard } from "@/components/mine/content-tabs";
import { ReadStatsCard } from "@/components/mine/read-stats";
import type { Prefetched } from "@/components/mine/types";
import { SkinPicker } from "@/components/skin/skin-picker";
import { PageTitle } from "@/components/wan/page-title";
import { TabMineIcon } from "@/components/icons/hm-icons";
import { useLogout, useUser } from "@/hooks/wan-queries";
import { setAppLanguage } from "@/app/actions/settings";
import { APP_LOCALES, type LanguageMode } from "@/i18n/config";
import { friendlyWanError } from "@/lib/wan/error-message";
import type { Article, CoinRankEntry, CoinRecord, CollectArticle } from "@/lib/wan/models";
import { userDisplayName } from "@/lib/wan/models";
import { cn } from "@/lib/utils";

/*
 * 我的页视图（对应鸿蒙 Mine）：用户卡 + 积分概览 + 阅读统计 + 内容 Tab（收藏 / 我的分享 / 足迹）
 * + 设置卡（语言/主题）+ 皮肤选择器 + 退出登录。
 * - 登录态由 useUser() 订阅（对应 AppStorage wanLogged/wanUser 全局发布）；
 *   加载中显示骨架、失败显示可重试的错误条 —— 不再把「加载中 / 失败」都画成「未登录」
 * - 账号数据（积分 / 收藏 / 分享 / 排行榜）首屏由 RSC 预取（Promise 直传，Suspense 内流式补上），
 *   客户端 hooks 仍是唯一真相：预取失败 / 会话过期时照常经 /api/wan 取数或收起整块
 * - 阅读统计来自本地足迹，纯客户端
 * - 主题三态经 next-themes（对应 ThemeManager.setMode，即时生效）
 * - 语言三态经 Server Action 写 cookie + router.refresh（对应语言菜单，Web 即时生效）
 * - 节日皮肤经 SkinPicker 即时切换（写 cookie，装饰层与调色板立刻生效）
 * - 退出经 AlertDialog 二次确认（对应 AlertDialog「确定退出当前账号？」）
 */

const THEME_OPTIONS = ["system", "light", "dark"] as const;
type ThemeOption = (typeof THEME_OPTIONS)[number];

export function MineView({
  languageMode,
  hasSession,
  coins,
  rank,
  collect,
  shares,
  anchorMs,
}: {
  languageMode: LanguageMode;
  /** 服务端是否读到 wan_auth 会话 cookie（决定首屏是否发起预取、是否先画账号数据区块） */
  hasSession: boolean;
  coins: Prefetched<CoinRecord>;
  /** 积分排行榜首屏（公开数据；未登录时不发起） */
  rank: Prefetched<CoinRankEntry>;
  collect: Prefetched<CollectArticle>;
  shares: Prefetched<Article>;
  /** 服务端渲染时刻（毫秒）：积分趋势与阅读统计按它分日，SSR 与水合结果一致 */
  anchorMs: number;
}) {
  const t = useTranslations();
  const router = useRouter();
  const userQuery = useUser();
  const user = userQuery.data ?? null;
  const logout = useLogout();

  const displayName = userDisplayName(user);
  // 已确认登录，或「服务端见过会话、客户端还没结论」（加载中 / 查询失败）：展示账号数据区块。
  // 一旦客户端确认未登录（data === null），整块收起 —— 不会拿过期 cookie 一直报错。
  const authed = user !== null || (hasSession && userQuery.data === undefined);

  return (
    <div className="mx-auto max-w-5xl pb-40">
      <PageTitle>{t("mine.title")}</PageTitle>

      {/* 用户卡：已登录头像+昵称+统计；未登录占位+去登录（对应原版两态） */}
      <GlassCard variant="lg" className="mx-4 mt-4 p-4.5">
        {userQuery.isPending ? (
          <UserCardSkeleton />
        ) : user ? (
          <>
            <div className="flex items-center gap-4">
              <AvatarCircle letter={displayName.charAt(0).toUpperCase()} />
              <div className="min-w-0">
                <p className="truncate text-lg font-medium text-pal-text-primary">{displayName}</p>
                <p className="truncate text-xs text-pal-text-tertiary">{user.username}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3">
              <StatCell label={t("mine.statCoin")} value={String(user.coinCount)} />
              <StatCell label={t("mine.statLevel")} value={String(user.level)} />
              <StatCell label={t("mine.statRank")} value={String(user.rank)} />
            </div>
          </>
        ) : userQuery.isError ? (
          // 没有任何缓存数据时的失败：只显示「加载失败 + 重试」，不能画成「未登录」——
          // 网络超时并不等于登录态失效，误导用户去重新登录是错的
          <UserCardError
            message={friendlyWanError(userQuery.error, (key) => t(key))}
            onRetry={() => void userQuery.refetch()}
          />
        ) : (
          <>
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-pal-card">
                <TabMineIcon className="h-7 w-7 text-pal-idle" />
              </div>
              <div>
                <p className="text-lg font-medium text-pal-text-primary">{t("mine.notLoggedIn")}</p>
                <p className="mt-0.5 text-xs text-pal-text-tertiary">{t("mine.loginHint")}</p>
              </div>
            </div>
            <Button
              onClick={() => router.push("/login")}
              // 手机端整宽（对应原版）；宽屏不再被拉成横贯整张卡片的长条
              className="mt-4 h-10.5 w-full rounded-full bg-pal-accent text-white hover:bg-pal-accent/90 sm:w-auto sm:min-w-40 sm:px-8"
            >
              {t("mine.goLogin")}
            </Button>
          </>
        )}
        {/* 已有旧数据时的失败（刷新失败）：保留用户信息，下方加一条可重试的提示 */}
        {userQuery.isError && user ? (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-pal-muted px-3 py-2"
          >
            <p className="min-w-0 flex-1 text-xs text-pal-text-secondary">
              {friendlyWanError(userQuery.error, (key) => t(key))}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void userQuery.refetch()}
              className="shrink-0 text-pal-accent hover:text-pal-accent"
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : null}
      </GlassCard>

      {/* 积分概览：近 7 日柱状图 + 可展开的积分明细 / 排行榜（已登录才显示） */}
      {authed ? (
        <CoinSection
          promise={coins}
          rank={rank}
          me={user ? { userId: user.id, rank: user.rank } : null}
          anchorMs={anchorMs}
        />
      ) : null}

      {/* 阅读统计：今日 / 近 7 日篇数（本地足迹；没有记录时整块不渲染） */}
      <ReadStatsCard anchorMs={anchorMs} />

      {/* 内容 Tab：收藏 / 我的分享 / 足迹（足迹本地可用，收藏与分享需登录） */}
      <MineContentCard authed={authed} collect={collect} shares={shares} />

      {/* 设置卡：语言 / 主题 两行，行点击弹磨砂菜单 */}
      <GlassCard variant="lg" className="mx-4 mt-4 overflow-hidden p-0">
        <SettingRow
          label={t("mine.settingLanguage")}
          popover={<LanguageMenu current={languageMode} />}
        />
        <div className="mx-4 h-px bg-pal-card-border" />
        <SettingRow label={t("mine.settingTheme")} popover={<ThemeMenu />} />
      </GlassCard>

      {/* 节日皮肤：点一下全站生效（详见 components/skin/skin-picker.tsx） */}
      <SkinPicker />

      {/* 退出登录：固定底部样式由流内留白承担（登录态才显示） */}
      {user ? (
        <div className="mx-4 mt-6">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <GlassCard
                role="button"
                tabIndex={0}
                className="flex h-[52px] cursor-pointer items-center justify-center text-[15px] text-pal-accent"
              >
                {t("mine.logout")}
              </GlassCard>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("mine.logout")}</AlertDialogTitle>
                <AlertDialogDescription>{t("mine.logoutConfirm")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => logout.mutate()}
                  className="bg-pal-accent text-white hover:bg-pal-accent/90"
                >
                  {t("common.confirm")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
    </div>
  );
}

// —— 内部组件 ——

/** 用户卡失败态：登录态查询失败且无缓存数据时展示（与「未登录」严格区分） */
function UserCardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations();
  return (
    // 手机端居中堆叠；宽屏改成「左信息 + 右按钮」一行，避免大片空白里孤零零一个小按钮
    <div
      role="alert"
      className="flex flex-col items-center gap-3 py-2 text-center sm:flex-row sm:justify-between sm:gap-4 sm:text-left"
    >
      <p className="text-sm text-pal-text-secondary">{message}</p>
      <Button
        variant="outline"
        onClick={onRetry}
        className="h-9 shrink-0 rounded-full px-5 text-pal-accent hover:bg-pal-muted hover:text-pal-accent"
      >
        {t("common.retry")}
      </Button>
    </div>
  );
}

function AvatarCircle({ letter }: { letter: string }) {
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-pal-accent">
      <span className="text-2xl font-medium text-white">{letter}</span>
    </div>
  );
}

/** 用户卡骨架：登录态查询在途时占位，避免已登录用户先看到「未登录」再闪回 */
function UserCardSkeleton() {
  return (
    <div aria-hidden data-testid="user-card-skeleton">
      <div className="flex items-center gap-4">
        <Skeleton className="h-14 w-14 shrink-0 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-28 rounded-md" />
          <Skeleton className="h-3 w-20 rounded-md" />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
      </div>
    </div>
  );
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-lg font-medium text-pal-text-primary">{value}</span>
      <span className="text-[11px] text-pal-text-tertiary">{label}</span>
    </div>
  );
}

function SettingRow({ label, popover }: { label: string; popover: React.ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-[52px] w-full cursor-pointer items-center justify-between px-4 text-left"
        >
          <span className="text-[15px] text-pal-text-primary">{label}</span>
          <span className="text-[13px] text-pal-text-tertiary">›</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[170px] rounded-2xl p-1 shadow-glass-lg">
        {popover}
      </PopoverContent>
    </Popover>
  );
}

function MenuOption({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex h-[42px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-sm",
        "hover:bg-pal-muted",
        active ? "font-medium text-pal-text-primary" : "text-pal-text-secondary",
      )}
    >
      {label}
      {active ? <Check className="h-4 w-4 text-pal-accent" /> : null}
    </button>
  );
}

function LanguageMenu({ current }: { current: LanguageMode }) {
  const t = useTranslations();
  const router = useRouter();
  const options: LanguageMode[] = ["system", ...APP_LOCALES];
  const labelFor = (mode: LanguageMode) =>
    mode === "system" ? t("language.system") : t(`language.${mode}`);

  return (
    <>
      {options.map((mode) => (
        <MenuOption
          key={mode}
          label={labelFor(mode)}
          active={current === mode}
          onSelect={() => {
            void setAppLanguage(mode).then(() => {
              router.refresh();
              toast.success(t("language.changedToast"));
            });
          }}
        />
      ))}
    </>
  );
}

function ThemeMenu() {
  const t = useTranslations();
  const { theme, setTheme } = useTheme();
  const labels: Record<ThemeOption, string> = {
    system: t("theme.system"),
    light: t("theme.light"),
    dark: t("theme.dark"),
  };

  return (
    <>
      {THEME_OPTIONS.map((option) => (
        <MenuOption
          key={option}
          label={labels[option]}
          active={theme === option}
          onSelect={() => setTheme(option)}
        />
      ))}
    </>
  );
}
