/*
 * 上游路径策略：/api/wan 代理放行哪些上游路径、哪些可以进公共缓存。
 *
 * 抽成独立模块（而不是写在 route.ts 里）的原因：端点注册表（endpoints.ts）、
 * 代理路由和契约测试要共用同一份判定 —— 新增端点如果忘了加白名单，
 * 契约测试会直接失败，而不是等到线上 403。
 */

/** 业务域前缀白名单（对应鸿蒙侧实际调用的全部接口域 + Web 新增的积分排行榜） */
export const ALLOWED_UPSTREAM_PREFIXES = [
  "article",
  "banner",
  "coin",
  "tree",
  "project",
  "user",
  "lg",
  "wxarticle",
] as const;

export type UpstreamPrefix = (typeof ALLOWED_UPSTREAM_PREFIXES)[number];

/**
 * 用户态域：请求与响应都带会话，恒 no-store、不进公共缓存。
 * - user：登录 / 注册 / 登出 / 用户信息 / 我的分享
 * - lg：收藏 / 积分明细等「我的」页数据（wanandroid 把它们放在 /lg 下）
 * coin（积分排行榜）是公开数据，不在用户态域内：可进公共缓存
 */
const SESSION_PREFIXES: ReadonlySet<string> = new Set(["user", "lg"]);

export interface UpstreamPathPolicy {
  /** 首个路径段（空串表示根路径） */
  segment: string;
  /** 是否在白名单内 */
  allowed: boolean;
  /** 是否为用户态路径（需转发 cookie、不可公共缓存） */
  session: boolean;
}

/** 占位基址：只用于借助 WHATWG URL 解析器做路径规范化，不会被真正请求 */
const NORMALIZE_BASE = "https://upstream.invalid";

/**
 * 逐段解码后做严格校验：
 * - `.` / `..` 点段（含 %2e 编码形式）→ 拒绝
 * - 编码后的斜杠 / 反斜杠（%2f、%5c）→ 拒绝：WHATWG 解析器不会拆开它们，
 *   但上游服务器（Nginx）解码后会把 `..%2fadmin` 规范成 `/admin`，从而绕过首段白名单
 * - 非法百分号编码 → 拒绝
 */
function hasUnsafeSegment(pathname: string): boolean {
  for (const raw of pathname.split("/")) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return true;
    }
    if (decoded === "." || decoded === ".." || decoded.includes("/") || decoded.includes("\\")) {
      return true;
    }
  }
  return false;
}

/**
 * 判定上游路径（可带查询串）的策略属性。
 *
 * 先按 WHATWG 规则规范化再判定 —— 与 fetch 实际请求的 URL 完全一致，
 * 因此 `/article/../admin`、`/%2e%2e/admin`、`//evil.example/x` 这类
 * 「首段看起来在白名单里、解析后却指向别处」的路径不会绕过白名单。
 */
export function classifyUpstreamPath(upstreamPath: string): UpstreamPathPolicy {
  const path = upstreamPath.split("?")[0] ?? "";
  let segment = "";
  let sameOrigin = false;
  let unsafe = true;
  try {
    const url = new URL(path, NORMALIZE_BASE);
    sameOrigin = url.origin === NORMALIZE_BASE;
    segment = url.pathname.replace(/^\//, "").split("/")[0] ?? "";
    unsafe = hasUnsafeSegment(url.pathname);
  } catch {
    // 非法 URL：保持 allowed=false
  }
  return {
    segment,
    allowed:
      sameOrigin && !unsafe && (ALLOWED_UPSTREAM_PREFIXES as readonly string[]).includes(segment),
    session: SESSION_PREFIXES.has(segment),
  };
}
