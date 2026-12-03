import type { ZodType } from "zod";
import { WanError } from "./error";

/*
 * 浏览器侧 wanandroid 访问助手：统一走 /api/wan 代理。
 * - 代理返回结构化 wanError 时还原为 WanError 抛出
 * - 否则返回 WanResult 外壳（业务码由调用方按 -1001 等约定处理）
 * - 每个请求都带超时；调用方（TanStack Query）传入的 signal 生效，
 *   组件卸载 / queryKey 变化时在途请求立即中止，不再堆积
 */

/** 浏览器 → 本站代理的请求超时：大于服务端总预算（20s），留出网络余量 */
const CLIENT_TIMEOUT_MS = 25_000;

/** 组合「调用方取消」与「超时」两个信号；老浏览器没有 AbortSignal.any 时退回只用调用方信号 */
function linkSignals(caller: AbortSignal | undefined, timeout: AbortSignal): AbortSignal {
  if (caller === undefined) {
    return timeout;
  }
  return typeof AbortSignal.any === "function" ? AbortSignal.any([caller, timeout]) : caller;
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

export interface ClientWanResult<T> {
  errorCode: number;
  errorMsg: string;
  data: T;
}

export async function apiWan<T>(path: string, init?: RequestInit): Promise<ClientWanResult<T>> {
  let response: Response;
  try {
    response = await fetch(`/api/wan${path}`, {
      cache: "no-store",
      credentials: "same-origin",
      ...init,
      signal: linkSignals(init?.signal ?? undefined, AbortSignal.timeout(CLIENT_TIMEOUT_MS)),
    });
  } catch (error) {
    // 调用方主动取消：抛 AbortError（TanStack Query 识别为取消，不进错误态）
    if (init?.signal?.aborted === true) {
      throw abortError();
    }
    // 超时 / 网络失败 → WanError（TimeoutError 由 WanError.from 归一为 timeout）
    throw WanError.from(error);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new WanError("network", -1, "代理响应不是合法 JSON");
  }

  if (typeof body === "object" && body !== null && "wanError" in body) {
    throw WanError.fromProxyBody(body);
  }

  return body as ClientWanResult<T>;
}

export function apiWanGet<T>(path: string, init?: RequestInit): Promise<ClientWanResult<T>> {
  return apiWan<T>(path, { ...init, method: "GET" });
}

export function apiWanForm<T>(
  path: string,
  form: Record<string, string>,
): Promise<ClientWanResult<T>> {
  const body = new URLSearchParams(form).toString();
  return apiWan<T>(path, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

/**
 * 取数 + zod 校验一步到位：业务码非 0 抛 BUSINESS，结构不符抛 PARSE，
 * 客户端 hook 与服务端仓库共享同一套 DTO schema 与模型转换器。
 */
export async function apiWanData<T>(
  schema: ZodType<T>,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const result = await apiWan<unknown>(path, init);
  if (result.errorCode !== 0) {
    throw WanError.business(result.errorCode, result.errorMsg);
  }
  const parsed = schema.safeParse(result.data);
  if (!parsed.success) {
    throw WanError.parse(`响应结构不符: ${path} ${parsed.error.message}`);
  }
  return parsed.data;
}
