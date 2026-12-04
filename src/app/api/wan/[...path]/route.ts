import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { resolveSessionUpdate, WAN_AUTH_COOKIE, WAN_AUTH_MAX_AGE_SECONDS } from "@/lib/api/session";
import { env } from "@/lib/config/env";
import { BodyTooLargeError, readStreamTextWithCap } from "@/lib/http/read-body";
import { logger } from "@/lib/observability/logger";
import { checkRateLimit, clientIp } from "@/lib/observability/rate-limit";
import { wanFetch, wanPublicPathTag } from "@/lib/wan/client";
import { WAN_ERROR_KIND, WanError } from "@/lib/wan/error";
import { classifyUpstreamPath } from "@/lib/wan/upstream-policy";

/*
 * wanandroid 代理：/api/wan/<upstream-path> —— 浏览器侧唯一的数据入口。
 * 复刻鸿蒙 CookieInterceptor 的会话语义：
 * 1. 读取 HttpOnly wan_auth cookie → 作为 Cookie 头转发上游（仅用户态请求）
 * 2. 收集上游 set-cookie → mergeCookies 合并（空值=删除语义）
 * 3. 仅在 jar 真的变化时回写 wan_auth（HttpOnly；生产环境带 secure），见 session.ts
 * 4. 上游 JSON 与业务码原样透传；传输类错误转为结构化 wanError 响应体
 * 5. 上游路径白名单：只放行业务域前缀，防止开放代理被滥用
 *
 * 缓存分层（Route Handler 不受页面段 force-dynamic 覆盖，缓存在此层真正生效）：
 * - 公共内容域 GET（article/banner/tree/project/wxarticle）与登录态解耦：不转发 cookie、
 *   不触碰会话、走 Next 数据缓存（仅 200 会被存）+ 按路径 tag
 * - user / lg 域与所有写请求：恒 no-store 且转发 cookie（会话不可缓存）
 *
 * 表单参数（登录/注册）与 JSON body 均直接透传（有体积上限）。
 */

export const runtime = "nodejs";
/** 函数时限必须大于「读超时 × 重试 + 退避」的总预算（env.WAN_TOTAL_TIMEOUT_MS = 20s） */
export const maxDuration = 30;

interface WanErrorBody {
  wanError: { kind: string; code: number; message: string };
}

function errorResponse(
  error: WanError,
  requestId: string,
  init?: { status?: number; headers?: Record<string, string> },
): NextResponse<WanErrorBody> {
  return NextResponse.json(
    { wanError: { kind: error.kind, code: error.code, message: error.message } },
    {
      status: init?.status ?? 200, // 业务/传输错误默认统一 200，由响应体区分
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "private, no-store",
        "x-request-id": requestId,
        ...init?.headers,
      },
    },
  );
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

async function handle(request: NextRequest): Promise<NextResponse> {
  const started = Date.now();
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const { pathname, search } = request.nextUrl;
  // /api/wan 之后的部分即上游路径（含查询串透传）
  const upstreamPath = (pathname.replace(/^\/api\/wan/, "") || "/") + search;
  const {
    segment: firstSegment,
    allowed,
    session: isUserState,
  } = classifyUpstreamPath(upstreamPath);
  const logPath = upstreamPath.split("?")[0] ?? upstreamPath;

  // 白名单校验：首个路径段必须在业务域内（策略与端点注册表的契约由 upstream-policy 测试保证）
  if (!allowed) {
    logger.warn("wan.proxy.blocked", { requestId, method: request.method, path: logPath });
    return errorResponse(
      new WanError(WAN_ERROR_KIND.CLIENT, 403, `blocked upstream path: /${firstSegment}`),
      requestId,
    );
  }

  // 限流（尽力而为，单实例）：拿不到 IP 时放行
  const ip = clientIp(request.headers);
  if (ip !== null) {
    const limit = await checkRateLimit(
      `wan:${ip}`,
      env.RATE_LIMIT_MAX_REQUESTS,
      env.RATE_LIMIT_WINDOW_MS,
    );
    if (!limit.allowed) {
      logger.warn("wan.proxy.ratelimited", { requestId, method: request.method, path: logPath });
      return errorResponse(
        new WanError(WAN_ERROR_KIND.CLIENT, 429, "请求过于频繁，请稍后再试"),
        requestId,
        {
          status: 429,
          headers: { "retry-after": String(limit.retryAfterSeconds) },
        },
      );
    }
  }

  const isGet = request.method === "GET";
  const isPublicRead = isGet && !isUserState;
  // 公共内容读请求与登录态彻底解耦：不读、不写、不续期 wan_auth
  const authCookie = isPublicRead ? undefined : request.cookies.get(WAN_AUTH_COOKIE)?.value;

  // 请求体：表单 / JSON 原样透传，带体积上限（流式累计，超限即中止）
  const contentType = request.headers.get("content-type") ?? "";
  let upstreamBody: string | undefined;
  if (!isGet && contentType !== "") {
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > env.WAN_MAX_BODY_BYTES) {
      return errorResponse(new WanError(WAN_ERROR_KIND.CLIENT, 413, "请求体过大"), requestId);
    }
    try {
      upstreamBody = await readStreamTextWithCap(request.body, env.WAN_MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return errorResponse(new WanError(WAN_ERROR_KIND.CLIENT, 413, "请求体过大"), requestId);
      }
      throw error;
    }
  }

  const tag = wanPublicPathTag(upstreamPath);

  try {
    const upstream = await wanFetch(upstreamPath, {
      method: isGet ? "GET" : "POST",
      cookie: authCookie,
      rawBody: upstreamBody,
      contentType: upstreamBody === undefined ? undefined : contentType,
      cache: isPublicRead ? "public" : "no-store",
      tag: isPublicRead ? tag : undefined,
      signal: request.signal,
      requestId,
    });

    // 上游非 2xx：转结构化错误（fetch 数据缓存只存 200，不会被污染）
    if (!upstream.ok) {
      return errorResponse(WanError.fromStatus(upstream.status), requestId);
    }

    // 上游 200 但不是 JSON（典型：WAF 拦截页 / 网关错误页）：立即驱逐该路径缓存，
    // 避免拦截页被当成正常数据共享 120s；下次请求重新回源
    if (!isJson(upstream.text)) {
      if (isPublicRead) {
        revalidateTag(tag, { expire: 0 });
      }
      logger.warn("wan.proxy.non_json", {
        requestId,
        path: logPath,
        upstreamStatus: upstream.status,
        contentType: upstream.contentType,
      });
      return errorResponse(WanError.parse("上游返回的不是 JSON"), requestId);
    }

    // cookie 会话推进：仅用户态请求，且仅在 jar 真的变化时回写
    const update = isPublicRead
      ? { action: "none" as const }
      : resolveSessionUpdate(authCookie, upstream.setCookies);

    const nextResponse = new NextResponse(upstream.text, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "private, no-store",
        "x-request-id": requestId,
      },
    });
    if (update.action === "delete") {
      nextResponse.cookies.delete(WAN_AUTH_COOKIE);
    } else if (update.action === "set") {
      nextResponse.cookies.set(WAN_AUTH_COOKIE, update.value, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: WAN_AUTH_MAX_AGE_SECONDS,
      });
    }

    logger.info("wan.proxy", {
      requestId,
      method: request.method,
      segment: firstSegment,
      path: logPath,
      upstreamStatus: upstream.status,
      attempts: upstream.attempts,
      upstreamMs: upstream.costMs,
      totalMs: Date.now() - started,
      cache: isPublicRead ? "public" : "no-store",
      session: update.action,
    });
    return nextResponse;
  } catch (error) {
    const wan = WanError.from(error);
    logger.warn("wan.proxy.error", {
      requestId,
      method: request.method,
      segment: firstSegment,
      path: logPath,
      kind: wan.kind,
      message: wan.message,
      totalMs: Date.now() - started,
    });
    return errorResponse(wan, requestId);
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
