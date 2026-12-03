import type zhMessages from "./messages/zh";

/*
 * 按路由下发文案 namespace。
 *
 * 背景：根布局把整份文案表塞进 NextIntlClientProvider，15 个 namespace 会随每个页面的
 * RSC 载荷一起序列化并水合 —— 用户只看得到其中 3~5 个。
 *
 * 规则：
 * - 根布局只下发 SHARED_NAMESPACES（外壳与通用组件：导航、列表脚、错误态）
 * - 各路由用 <RouteIntlProvider namespaces={…}> 追加自己的 namespace
 *   （next-intl 的嵌套 Provider 是「替换」而非「合并」，所以它会带上 shared + 路由专属）
 * - 服务端 getTranslations() 不经过 Provider，namespace 不需要下发（见 CATALOG_ONLY）
 *
 * 新增页面 / 组件时由 namespaces.test.ts 的「可达性扫描」兜底：
 * 任何客户端组件用到的 namespace 如果没被下发，测试直接失败。
 */

export type MessageNamespace = keyof Omit<typeof zhMessages, "appName">;

/** 所有页面都需要的外壳 / 通用 namespace */
export const SHARED_NAMESPACES = [
  "common",
  "tabs",
  "list",
  "errors",
] as const satisfies readonly MessageNamespace[];

/** 路由前缀 → 该路由额外需要的 namespace（最长前缀匹配；未命中则只有 shared） */
export const ROUTE_NAMESPACES: Readonly<Record<string, readonly MessageNamespace[]>> = {
  "/login": ["login"],
  "/register": ["register"],
  "/article/web": ["webDetail"],
  "/tree": ["system"],
  "/mine": ["mine", "theme", "language", "skins"],
  "/official": ["official"],
  "/system": ["system"],
};

/**
 * 只在服务端使用或暂未使用的 namespace，不需要进客户端载荷：
 * - lab：只在 RSC 里 getTranslations("lab")（Lab 子页是硬编码文案）
 * - home / project：1:1 复刻保留的文案表 key，当前没有调用点（错误态统一走 common / errors）
 */
export const CATALOG_ONLY_NAMESPACES = [
  "lab",
  "home",
  "project",
] as const satisfies readonly MessageNamespace[];

/** 路由需要的全部 namespace（shared + 路由专属） */
export function namespacesForRoute(pathname: string): MessageNamespace[] {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  let matched = "";
  for (const prefix of Object.keys(ROUTE_NAMESPACES)) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
      if (prefix.length > matched.length) {
        matched = prefix;
      }
    }
  }
  return [...SHARED_NAMESPACES, ...(matched === "" ? [] : (ROUTE_NAMESPACES[matched] ?? []))];
}

type Messages = Record<string, unknown>;

/** 从整份文案表里挑出指定 namespace（不修改入参；未知 namespace 直接忽略） */
export function pickMessages<T extends Messages>(
  messages: T,
  namespaces: readonly string[],
): Partial<T> {
  const picked: Partial<T> = {};
  for (const namespace of namespaces) {
    if (Object.hasOwn(messages, namespace)) {
      picked[namespace as keyof T] = messages[namespace] as T[keyof T];
    }
  }
  return picked;
}
