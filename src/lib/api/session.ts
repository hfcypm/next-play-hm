import { mergeCookies } from "@/lib/wan/cookies";

/*
 * 登录态会话（对应鸿蒙 Prefs 'wan_cookie' + CookieInterceptor）：
 * 浏览器持有 HttpOnly cookie `wan_auth`，内容为 wanandroid cookie 合并串。
 * - 代理路由：读取请求里的 wan_auth → 转发上游 → 合并上游 set-cookie → 回写
 * - RSC：只读（无法写 cookie），忽略上游轮换的 set-cookie（GET 请求不轮换）
 */

export const WAN_AUTH_COOKIE = "wan_auth";

/** 合并上游 set-cookie 到当前 jar，返回新串；空 jar 返回 null（应删除 cookie） */
export function applyUpstreamCookies(
  current: string | undefined,
  setCookies: readonly string[]
): string | null {
  return mergeCookies(current, setCookies);
}
