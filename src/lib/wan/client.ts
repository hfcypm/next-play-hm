import { z } from "zod";
import { WAN_ERROR_KIND, WanError } from "./error";
import type { WanResult } from "./types";
import { env } from "@/lib/config/env";

/*
 * 服务端 wanandroid 请求客户端：复刻鸿蒙 wanClient + 拦截器链的行为。
 * - 超时/重试参数来自 env（默认对应 setReadTimeout(15000) + RetryInterceptor(2, 500)）
 * - 重试：仅幂等 GET 且可重试错误（NETWORK/TIMEOUT），指数退避 base * 2^attempt；
 *   POST 立即抛出防重复提交
 * - 业务码：errorCode !== 0 统一抛 WanError(BUSINESS)，调用方只 catch 一种类型
 * - set-cookie 全量回传调用方（CookieInterceptor 的合并逻辑在 session 层做）
 */

export const WAN_BASE_URL = env.WAN_BASE_URL;
const READ_TIMEOUT_MS = env.WAN_READ_TIMEOUT_MS;
const MAX_RETRIES = env.WAN_MAX_RETRIES;
const BASE_DELAY_MS = env.WAN_RETRY_BASE_DELAY_MS;

/**
 * 公共 GET 进 Next 数据缓存的时长（秒）。
 * 注意：页面段 force-dynamic 会把路由内每个 fetch 强制覆盖为
 * { cache: 'no-store', next: { revalidate: 0 } }（Next 16 文档），因此该参数
 * 在 RSC 页面内不生效；真正生效点是 /api/wan 代理 Route Handler 对公共 GET
 * 的同款处理（Handler 不受页面段配置覆盖）。
 */
const PUBLIC_GET_REVALIDATE_SECONDS = 120;

export interface WanRequestInit {
  method?: "GET" | "POST";
  /** 上游鉴权 cookie 合并串 */
  cookie?: string;
  /** 表单参数（x-www-form-urlencoded，wanandroid 登录/注册必须表单提交） */
  form?: Record<string, string>;
  /** JSON 请求体 */
  body?: unknown;
  /** 追加查询参数（自动 encodeURIComponent） */
  query?: Record<string, string | number | undefined>;
  /** 视为「不抛错」的业务码（如 -1001 未登录），外壳原样返回给调用方自行处理 */
  acceptBusinessCodes?: readonly number[];
}

export interface WanCall<T> {
  result: WanResult<T>;
  /** 上游全部 set-cookie 原始值（供 session 层合并回写） */
  setCookies: string[];
  costMs: number;
}

function buildUrl(path: string, query?: WanRequestInit["query"]): string {
  const url = new URL(path, WAN_BASE_URL);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

async function doRealRequest(
  url: string,
  init: WanRequestInit,
): Promise<{ result: WanResult<unknown>; setCookies: string[]; costMs: number }> {
  const start = Date.now();
  const headers: Record<string, string> = {};
  if (init.cookie) {
    headers["cookie"] = init.cookie;
  }
  let body: string | undefined;
  if (init.form) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = Object.entries(init.form)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
  } else if (init.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.body);
  }

  let response: Response;
  const isGet = (init.method ?? "GET") === "GET";
  try {
    response = await fetch(url, {
      method: init.method ?? "GET",
      headers,
      body,
      // 缓存策略：公共 GET（无用户态）走 Next 数据缓存，函数同区域跨请求复用上游
      // 响应；带 cookie 或写请求保持 no-store（登录态/会话不可缓存）
      ...(isGet && !init.cookie
        ? { next: { revalidate: PUBLIC_GET_REVALIDATE_SECONDS } }
        : { cache: "no-store" as const }),
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
  } catch (error) {
    throw WanError.from(error);
  }

  const costMs = Date.now() - start;
  const setCookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];

  if (!response.ok) {
    throw WanError.fromStatus(response.status);
  }

  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw WanError.from(error);
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw WanError.parse(`JSON 解析失败: ${text.slice(0, 120)}`);
  }

  return { result: json as WanResult<unknown>, setCookies, costMs };
}

/**
 * 请求 wanandroid 并做 zod 校验，返回带外壳的结果。
 * 业务错误（errorCode !== 0）抛 WanError(BUSINESS)；schema 校验失败抛 WanError(PARSE)。
 */
export async function wanRequest<T>(
  schema: z.ZodType<T>,
  path: string,
  init: WanRequestInit = {},
): Promise<WanCall<T>> {
  const url = buildUrl(path, init.query);
  const isGet = (init.method ?? "GET") === "GET";
  const maxRetries = isGet ? MAX_RETRIES : 0;

  let lastError: WanError | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (attempt > 0) {
      // 指数退避：500ms → 1000ms（对应 RetryInterceptor baseDelay * 2^attempt）
      await new Promise((resolve) => setTimeout(resolve, BASE_DELAY_MS * 2 ** (attempt - 1)));
    }
    try {
      const { result, setCookies, costMs } = await doRealRequest(url, init);
      const accepted = init.acceptBusinessCodes?.includes(result.errorCode) ?? false;
      if (result.errorCode !== 0 && !accepted) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      const parsed = accepted
        ? { success: true as const, data: result.data }
        : schema.safeParse(result.data);
      if (!parsed.success) {
        throw WanError.parse(`响应结构不符: ${path} ${parsed.error.message}`);
      }
      return {
        result: {
          errorCode: result.errorCode,
          errorMsg: result.errorMsg,
          data: parsed.data as T,
        },
        setCookies,
        costMs,
      };
    } catch (error) {
      lastError = WanError.from(error);
      // 仅幂等 GET 的传输类错误进入下一轮重试
      if (!(isGet && lastError.isRetryable && attempt < maxRetries)) {
        throw lastError;
      }
    }
  }
  throw lastError ?? new WanError(WAN_ERROR_KIND.NETWORK, -1, "请求失败");
}

/** 不关心 data 结构、只判业务码的裸请求（如 /user/logout/json） */
export async function wanRequestRaw(
  path: string,
  init: WanRequestInit = {},
): Promise<WanCall<unknown>> {
  return wanRequest(z.unknown(), path, init);
}
