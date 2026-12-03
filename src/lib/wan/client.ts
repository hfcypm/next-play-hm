import { z } from "zod";
import { WAN_ERROR_KIND, WanError } from "./error";
import type { WanResult } from "./types";
import { env } from "@/lib/config/env";
import { BodyTooLargeError, readTextWithCap } from "@/lib/http/read-body";
import { logger } from "@/lib/observability/logger";

/*
 * 服务端 wanandroid 请求内核（唯一上游客户端）：
 * 代理 Route Handler 与 RSC 仓库都走这里，行为一致 —— 这是上一版「代理裸 fetch +
 * client.ts 双栈分叉」的收敛结果。
 *
 * - 超时：单次尝试 ≤ WAN_READ_TIMEOUT_MS，全部尝试 + 退避 ≤ WAN_TOTAL_TIMEOUT_MS
 * - 重试：仅幂等 GET 且可重试错误（NETWORK/TIMEOUT），指数退避 + 抖动；POST 立即抛出
 * - 取消：调用方 signal 中止时立即抛出，不重试
 * - 缓存：cache="public" 的 GET 进 Next 数据缓存（仅 200 会被存，见 Next 文档），
 *   其余恒 no-store；响应是否「该缓存」由调用方按内容再判定（见代理路由）
 * - 不抛业务异常：wanFetch 只负责传输，返回 status/text；业务码与 schema 由 wanRequest 处理
 */

export const WAN_BASE_URL = env.WAN_BASE_URL;
const READ_TIMEOUT_MS = env.WAN_READ_TIMEOUT_MS;
const MAX_RETRIES = env.WAN_MAX_RETRIES;
const BASE_DELAY_MS = env.WAN_RETRY_BASE_DELAY_MS;
const JITTER_MS = env.WAN_RETRY_JITTER_MS;
const TOTAL_TIMEOUT_MS = env.WAN_TOTAL_TIMEOUT_MS;
const PUBLIC_GET_REVALIDATE_SECONDS = env.WAN_PUBLIC_REVALIDATE_SECONDS;

/** 上游响应体上限：wanandroid 的 JSON 远小于此，防异常大响应打爆函数内存 */
const MAX_UPSTREAM_BYTES = 5_000_000;

/** 公共内容缓存的总 tag（可用于整体失效） */
export const WAN_PUBLIC_TAG = "wan-public";

/** 按上游路径的细粒度 tag：用于精准驱逐单条被污染的缓存 */
export function wanPublicPathTag(upstreamPath: string): string {
  return `wan-public:${upstreamPath}`.slice(0, 256);
}

export interface WanFetchInit {
  method?: "GET" | "POST";
  /** 上游鉴权 cookie 合并串 */
  cookie?: string;
  /** 表单参数（x-www-form-urlencoded，wanandroid 登录/注册必须表单提交） */
  form?: Record<string, string>;
  /** JSON 请求体 */
  body?: unknown;
  /** 已序列化好的请求体（代理原样透传用），优先于 form/body */
  rawBody?: string;
  /** rawBody 对应的 content-type */
  contentType?: string;
  /** 追加查询参数（自动 encodeURIComponent） */
  query?: Record<string, string | number | undefined>;
  /** public：公共内容 GET 进 Next 数据缓存；默认 no-store */
  cache?: "public" | "no-store";
  /** 公共缓存的按路径 tag */
  tag?: string;
  /** 调用方取消信号（浏览器断开等） */
  signal?: AbortSignal;
  /** 日志关联 ID */
  requestId?: string;
  /** 覆盖总预算（毫秒）；默认 env.WAN_TOTAL_TIMEOUT_MS */
  timeoutMs?: number;
  /** 覆盖最大重试次数；默认 env.WAN_MAX_RETRIES（POST 恒为 0） */
  retries?: number;
}

export interface WanRequestInit extends WanFetchInit {
  /** 视为「不抛错」的业务码（如 -1001 未登录），外壳原样返回给调用方自行处理 */
  acceptBusinessCodes?: readonly number[];
}

export interface WanFetchResult {
  status: number;
  ok: boolean;
  contentType: string;
  text: string;
  /** 上游全部 set-cookie 原始值（供 session 层合并回写） */
  setCookies: string[];
  attempts: number;
  costMs: number;
}

export interface WanCall<T> {
  result: WanResult<T>;
  setCookies: string[];
  costMs: number;
  attempts: number;
}

function buildUrl(path: string, query?: WanFetchInit["query"]): string {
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

export function isJsonContentType(contentType: string): boolean {
  return contentType.toLowerCase().includes("json");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchOnce(url: string, init: WanFetchInit, timeoutMs: number): Promise<Response> {
  const headers: Record<string, string> = {};
  if (init.cookie) {
    headers["cookie"] = init.cookie;
  }
  let body: string | undefined;
  if (init.rawBody !== undefined) {
    body = init.rawBody;
    if (init.contentType !== undefined && init.contentType !== "") {
      headers["content-type"] = init.contentType;
    }
  } else if (init.form) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = Object.entries(init.form)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
  } else if (init.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.body);
  }

  const isGet = (init.method ?? "GET") === "GET";
  const usePublicCache = isGet && init.cache === "public";
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init.signal === undefined ? timeout : AbortSignal.any([timeout, init.signal]);

  return fetch(url, {
    method: init.method ?? "GET",
    headers,
    body,
    // 缓存策略：公共 GET（无用户态）走 Next 数据缓存，同区域跨请求复用上游响应；
    // 带 cookie 或写请求保持 no-store（登录态/会话不可缓存）
    ...(usePublicCache
      ? {
          next: {
            revalidate: PUBLIC_GET_REVALIDATE_SECONDS,
            tags: [WAN_PUBLIC_TAG, ...(init.tag === undefined ? [] : [init.tag])],
          },
        }
      : { cache: "no-store" as const }),
    signal,
  });
}

/**
 * 请求 wanandroid 并返回原始响应（status + text），不解析、不抛业务异常。
 * 传输类失败（重试耗尽 / 超时 / 取消）抛 WanError。
 */
export async function wanFetch(path: string, init: WanFetchInit = {}): Promise<WanFetchResult> {
  const url = buildUrl(path, init.query);
  const method = init.method ?? "GET";
  const isGet = method === "GET";
  const maxRetries = isGet ? (init.retries ?? MAX_RETRIES) : 0;
  const started = Date.now();
  const deadline = started + (init.timeoutMs ?? TOTAL_TIMEOUT_MS);
  const logPath = path.split("?")[0] ?? path;
  let lastError: WanError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (attempt > 0) {
      // 指数退避 + 抖动（对应 RetryInterceptor baseDelay * 2^attempt）
      const remaining = deadline - Date.now();
      const delay = Math.min(
        BASE_DELAY_MS * 2 ** (attempt - 1) + Math.random() * JITTER_MS,
        Math.max(remaining, 0),
      );
      await sleep(delay);
      if (init.signal?.aborted === true) {
        throw lastError ?? new WanError(WAN_ERROR_KIND.NETWORK, -1, "请求已取消");
      }
    }

    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw lastError ?? new WanError(WAN_ERROR_KIND.TIMEOUT, -1, "请求超时（总预算耗尽）");
    }

    try {
      const response = await fetchOnce(url, init, Math.min(READ_TIMEOUT_MS, remaining));
      let text: string;
      try {
        text = await readTextWithCap(response, MAX_UPSTREAM_BYTES);
      } catch (error) {
        if (error instanceof BodyTooLargeError) {
          throw new WanError(WAN_ERROR_KIND.SERVER, -1, `上游响应过大（>${error.limit} 字节）`);
        }
        throw error;
      }
      const result: WanFetchResult = {
        status: response.status,
        ok: response.ok,
        contentType: response.headers.get("content-type") ?? "",
        text,
        setCookies:
          typeof response.headers.getSetCookie === "function"
            ? response.headers.getSetCookie()
            : [],
        attempts: attempt + 1,
        costMs: Date.now() - started,
      };
      logger.debug("wan.fetch", {
        requestId: init.requestId,
        method,
        path: logPath,
        status: result.status,
        attempts: result.attempts,
        costMs: result.costMs,
      });
      return result;
    } catch (error) {
      lastError = WanError.from(error);
      if (init.signal?.aborted === true) {
        throw lastError; // 调用方取消：立即抛出，不重试
      }
      const canRetry = isGet && lastError.isRetryable && attempt < maxRetries;
      logger.warn(canRetry ? "wan.fetch.retry" : "wan.fetch.error", {
        requestId: init.requestId,
        method,
        path: logPath,
        attempt: attempt + 1,
        kind: lastError.kind,
        message: lastError.message,
        costMs: Date.now() - started,
      });
      if (!canRetry) {
        throw lastError;
      }
    }
  }

  throw lastError ?? new WanError(WAN_ERROR_KIND.NETWORK, -1, "请求失败");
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
  const response = await wanFetch(path, init);
  if (!response.ok) {
    throw WanError.fromStatus(response.status);
  }

  let json: unknown;
  try {
    json = JSON.parse(response.text);
  } catch {
    throw WanError.parse(`JSON 解析失败: ${response.text.slice(0, 120)}`);
  }
  if (
    typeof json !== "object" ||
    json === null ||
    typeof (json as { errorCode?: unknown }).errorCode !== "number"
  ) {
    throw WanError.parse(`响应外壳不符: ${path}`);
  }

  const result = json as WanResult<unknown>;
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
    setCookies: response.setCookies,
    costMs: response.costMs,
    attempts: response.attempts,
  };
}

/** 不关心 data 结构、只判业务码的裸请求（如 /user/logout/json） */
export async function wanRequestRaw(
  path: string,
  init: WanRequestInit = {},
): Promise<WanCall<unknown>> {
  return wanRequest(z.unknown(), path, init);
}
