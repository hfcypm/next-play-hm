/*
 * 节日皮肤配置（鸿蒙 Mine 页「主题」的扩展：原版三态之外可叠加节日皮肤）。
 *
 * - id 即 <html data-skin> 的取值；"none" = 原版（不覆盖任何 token）
 * - cookie 'app_skin' 持久化（客户端写入，见 components/skin/skin-provider.tsx），
 *   根布局读取 → SSR 首屏就是正确皮肤，无闪烁
 * - 视觉（调色板 / 氛围背景 / 装饰动画）全部在 src/app/skins.css，这里只管 id 与文案 key：
 *   新增皮肤 = 本文件加一个 id + skins.css 加两组 token（light / .dark）+ zh/en 文案各一条
 */

export const SKIN_COOKIE = "app_skin";

/** cookie 有效期（秒）：一年，与 'app_language' 一致 */
export const SKIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const APP_SKINS = [
  "none",
  "spring-festival",
  "christmas",
  "halloween",
  "mid-autumn",
  "qixi",
  "duanwu",
] as const;

export type AppSkin = (typeof APP_SKINS)[number];

export const DEFAULT_SKIN: AppSkin = "none";

export function isAppSkin(value: unknown): value is AppSkin {
  return typeof value === "string" && (APP_SKINS as readonly string[]).includes(value);
}

/** 非法值（被篡改 / 旧版本的 cookie）一律回落到原版 */
export function resolveSkin(value: string | undefined | null): AppSkin {
  return isAppSkin(value) ? value : DEFAULT_SKIN;
}

export interface SkinMeta {
  id: AppSkin;
  /** i18n key：skins.<labelKey> */
  labelKey: string;
  /** i18n key：skins.<descKey> */
  descKey: string;
}

/** 「我的」页皮肤选择器的展示顺序（none 固定排第一） */
export const SKINS: readonly SkinMeta[] = [
  { id: "none", labelKey: "none", descKey: "noneDesc" },
  { id: "spring-festival", labelKey: "springFestival", descKey: "springFestivalDesc" },
  { id: "christmas", labelKey: "christmas", descKey: "christmasDesc" },
  { id: "halloween", labelKey: "halloween", descKey: "halloweenDesc" },
  { id: "mid-autumn", labelKey: "midAutumn", descKey: "midAutumnDesc" },
  { id: "qixi", labelKey: "qixi", descKey: "qixiDesc" },
  { id: "duanwu", labelKey: "duanwu", descKey: "duanwuDesc" },
];
