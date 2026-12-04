import { WAN_ERROR_NOT_LOGIN } from "./types";

/*
 * 统一错误收敛：复刻鸿蒙 networklib 的 HttpError（kind 分类 + code）。
 * 调用方只 catch 一种类型；isRetryable 对应 RetryInterceptor 的可重试判定。
 */

export const WAN_ERROR_KIND = {
  /** 网络不可达 / DNS / 连接失败 */
  NETWORK: "network",
  /** 超时 */
  TIMEOUT: "timeout",
  /** 上游 5xx */
  SERVER: "server",
  /** 上游 4xx */
  CLIENT: "client",
  /** wanandroid 业务错误（errorCode !== 0） */
  BUSINESS: "business",
  /** 响应不是合法 JSON 或 schema 校验失败 */
  PARSE: "parse",
} as const;

export type WanErrorKind = (typeof WAN_ERROR_KIND)[keyof typeof WAN_ERROR_KIND];

const WAN_ERROR_KINDS = new Set<string>(Object.values(WAN_ERROR_KIND));

/**
 * 把外部传入的 kind 字符串收敛为合法枚举值；未知值回落 NETWORK。
 * 注意：WAN_ERROR_KIND 的键是 NETWORK/TIMEOUT/…，值才是 "network"/"timeout"，
 * 查表必须按值判定（上一版按 WAN_ERROR_KIND[kind] 查，代理错误一律被降级成 network）。
 */
function toWanErrorKind(value: string | undefined): WanErrorKind {
  return value !== undefined && WAN_ERROR_KINDS.has(value)
    ? (value as WanErrorKind)
    : WAN_ERROR_KIND.NETWORK;
}

export class WanError extends Error {
  readonly kind: WanErrorKind;
  readonly code: number;

  constructor(kind: WanErrorKind, code: number, message: string) {
    super(message);
    this.name = "WanError";
    this.kind = kind;
    this.code = code;
  }

  /** 与鸿蒙 HttpError.toString 对齐：errorMsg 直接展示该串 */
  override toString(): string {
    if (this.kind === WAN_ERROR_KIND.BUSINESS) {
      return this.message;
    }
    return `${this.kind}(${this.code}): ${this.message}`;
  }

  /** 仅幂等 GET 的传输类错误可重试（NETWORK / TIMEOUT） */
  get isRetryable(): boolean {
    return this.kind === WAN_ERROR_KIND.NETWORK || this.kind === WAN_ERROR_KIND.TIMEOUT;
  }

  /** 把底层抛出的任意异常归一为 WanError（对应 HttpError.fromSystem） */
  static from(error: unknown): WanError {
    if (error instanceof WanError) {
      return error;
    }
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return new WanError(WAN_ERROR_KIND.TIMEOUT, -1, "请求超时");
    }
    if (error instanceof Error) {
      return new WanError(WAN_ERROR_KIND.NETWORK, -1, error.message);
    }
    return new WanError(WAN_ERROR_KIND.NETWORK, -1, String(error));
  }

  /** 判定 HTTP 状态码归属（5xx → SERVER，4xx → CLIENT） */
  static fromStatus(status: number): WanError {
    const kind = status >= 500 ? WAN_ERROR_KIND.SERVER : WAN_ERROR_KIND.CLIENT;
    return new WanError(kind, status, `HTTP ${status}`);
  }

  static parse(message: string): WanError {
    return new WanError(WAN_ERROR_KIND.PARSE, -1, message);
  }

  static business(code: number, message: string): WanError {
    return new WanError(WAN_ERROR_KIND.BUSINESS, code, message);
  }

  /** 从代理路由返回的结构化错误体还原（kind 缺省回落 NETWORK 语义） */
  static fromProxyBody(body: unknown): WanError {
    if (
      typeof body === "object" &&
      body !== null &&
      "wanError" in body &&
      typeof body.wanError === "object" &&
      body.wanError !== null
    ) {
      const e = body.wanError as { kind?: string; code?: number; message?: string };
      return new WanError(toWanErrorKind(e.kind), e.code ?? -1, e.message ?? "未知错误");
    }
    return new WanError(WAN_ERROR_KIND.NETWORK, -1, "代理响应异常");
  }
}

/**
 * 是否「未登录 / 会话失效」业务错误（-1001）。
 * 调用方据此引导重新登录，而不是给一个毫无意义的「重试」按钮。
 */
export function isNotLoggedInError(error: unknown): boolean {
  return (
    error instanceof WanError &&
    error.kind === WAN_ERROR_KIND.BUSINESS &&
    error.code === WAN_ERROR_NOT_LOGIN
  );
}
