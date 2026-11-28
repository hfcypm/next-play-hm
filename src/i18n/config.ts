/*
 * 语言配置：复刻鸿蒙 Mine 页语言菜单（跟随系统 / 简体中文 / English）。
 * 与鸿蒙差异：Web 切换即时生效（写 cookie + router.refresh），无冷启动等待。
 * cookie 'app_language' 对应鸿蒙 Preferences 'app_language'；'system' 时按
 * Accept-Language 请求头解析。
 */

export const LOCALE_COOKIE = "app_language";

export const APP_LOCALES = ["zh", "en"] as const;
export type AppLocale = (typeof APP_LOCALES)[number];

export type LanguageMode = "system" | AppLocale;

export const DEFAULT_LOCALE: AppLocale = "zh";

export function isAppLocale(value: string): value is AppLocale {
  return (APP_LOCALES as readonly string[]).includes(value);
}

export function isLanguageMode(value: string): value is LanguageMode {
  return value === "system" || isAppLocale(value);
}

/** mode='system' 时按 Accept-Language 推断；命中 zh 系则中文，否则英文 */
export function localeFromAcceptLanguage(header: string | null): AppLocale {
  if (!header) {
    return DEFAULT_LOCALE;
  }
  const parts = header.split(",").map((part) => part.trim().toLowerCase());
  return parts.some((part) => part.startsWith("zh")) ? "zh" : "en";
}
