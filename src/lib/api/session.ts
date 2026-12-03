import { mergeCookies } from "@/lib/wan/cookies";

/*
 * 登录态会话（对应鸿蒙 Prefs 'wan_cookie' + CookieInterceptor）：
 * 浏览器持有 HttpOnly cookie `wan_auth`，内容为 wanandroid cookie 合并串。
 * 代理路由：读取请求里的 wan_auth → 转发上游 → 合并上游 set-cookie → 按需回写。
 *
 * 写回策略（修复上一版的并发丢更新）：
 * - 上游没有下发 set-cookie → 什么都不做（不回写、不续期、不发删除头）
 * - 合并结果与当前 jar 相同 → 什么都不做
 * - 合并后 jar 为空 → 删除 cookie（登出 / 会话过期）
 * 否则并发场景下，一个「读到旧 jar 的公共 GET」会用旧值覆盖刚登录写入的新 jar。
 *
 * 安全边界：wan_auth 是 bearer token（客户端持有），只用于向上游转发，
 * 绝不作为服务端授权判断依据。
 */

export const WAN_AUTH_COOKIE = "wan_auth";
export const WAN_AUTH_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export type SessionUpdate =
  { action: "none" } | { action: "set"; value: string } | { action: "delete" };

/** 合并上游 set-cookie 到当前 jar，返回新串；空 jar 返回 null（应删除 cookie） */
export function applyUpstreamCookies(
  current: string | undefined,
  setCookies: readonly string[],
): string | null {
  return mergeCookies(current, setCookies);
}

/** 计算本次响应需要对 wan_auth 做什么（无变化时为 none） */
export function resolveSessionUpdate(
  current: string | undefined,
  setCookies: readonly string[],
): SessionUpdate {
  if (setCookies.length === 0) {
    return { action: "none" };
  }
  const merged = applyUpstreamCookies(current, setCookies);
  if (merged === null) {
    return current === undefined ? { action: "none" } : { action: "delete" };
  }
  if (merged === current) {
    return { action: "none" };
  }
  return { action: "set", value: merged };
}
