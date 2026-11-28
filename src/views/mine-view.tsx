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
import { GlassCard } from "@/components/wan/glass-card";
import { PageTitle } from "@/components/wan/page-title";
import { TabMineIcon } from "@/components/icons/hm-icons";
import { useLogout, useUser } from "@/hooks/wan-queries";
import { setAppLanguage } from "@/app/actions/settings";
import { APP_LOCALES, type LanguageMode } from "@/i18n/config";
import { userDisplayName } from "@/lib/wan/models";
import { cn } from "@/lib/utils";

/*
 * 我的页视图（对应鸿蒙 Mine）：用户卡 + 设置卡（语言/主题/官网外链）+ 退出登录。
 * - 登录态由 useUser() 订阅（对应 AppStorage wanLogged/wanUser 全局发布）
 * - 主题三态经 next-themes（对应 ThemeManager.setMode，即时生效）
 * - 语言三态经 Server Action 写 cookie + router.refresh（对应语言菜单，Web 即时生效）
 * - 官网行是 Web 新增的数据来源署名入口（原版无此行），新标签页打开 wanandroid.com
 * - 退出经 AlertDialog 二次确认（对应 AlertDialog「确定退出当前账号？」）
 */

const THEME_OPTIONS = ["system", "light", "dark"] as const;
type ThemeOption = (typeof THEME_OPTIONS)[number];

export function MineView({ languageMode }: { languageMode: LanguageMode }) {
  const t = useTranslations();
  const router = useRouter();
  const userQuery = useUser();
  const user = userQuery.data ?? null;
  const logout = useLogout();

  const displayName = userDisplayName(user);

  return (
    <div className="mx-auto max-w-5xl pb-40">
      <PageTitle>{t("mine.title")}</PageTitle>

      {/* 用户卡：已登录头像+昵称+统计；未登录占位+去登录（对应原版两态） */}
      <GlassCard variant="lg" className="mx-4 mt-4 p-4.5">
        {user ? (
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
              className="mt-4 h-10.5 w-full rounded-full bg-pal-accent text-white hover:bg-pal-accent/90"
            >
              {t("mine.goLogin")}
            </Button>
          </>
        )}
      </GlassCard>

      {/* 设置卡：语言 / 主题 两行点击弹磨砂菜单；官网行外跳新标签页 */}
      <GlassCard variant="lg" className="mx-4 mt-4 overflow-hidden p-0">
        <SettingRow
          label={t("mine.settingLanguage")}
          popover={<LanguageMenu current={languageMode} />}
        />
        <div className="mx-4 h-px bg-pal-card-border" />
        <SettingRow label={t("mine.settingTheme")} popover={<ThemeMenu />} />
        <div className="mx-4 h-px bg-pal-card-border" />
        <a
          href="https://www.wanandroid.com/"
          target="_blank"
          rel="noreferrer noopener"
          className="flex h-[52px] w-full items-center justify-between px-4"
        >
          <span className="text-[15px] text-pal-text-primary">{t("common.officialSite")}</span>
          <span className="text-[13px] text-pal-text-tertiary">›</span>
        </a>
      </GlassCard>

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

function AvatarCircle({ letter }: { letter: string }) {
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-pal-accent">
      <span className="text-2xl font-medium text-white">{letter}</span>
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
