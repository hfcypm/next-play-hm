import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { BodyTooLargeError, readStreamTextWithCap, readTextWithCap } from "@/lib/http/read-body";
import { logger } from "@/lib/observability/logger";
import { checkRateLimit, clientIp } from "@/lib/observability/rate-limit";

/*
 * httpbin 代理：/api/httpbin/<path> —— 供 Lab 网络测试页演示三种请求用法
 * （GET 原始响应 / GET 泛型解析 / POST JSON），与鸿蒙 NetTest 页对齐。
 *
 * 它是整站唯一的「通用 HTTP 出口」，所以按开放代理对待：
 * - 上游主机固定为 httpbin.org（由本模块写死，不接受任何入参）
 * - 路径白名单：只有演示用到的端点可转发
 * - 请求体 / 响应体 / 查询串都有上限，避免被当作放大器或灌爆内存
 * - 独立限流（30 次/分/IP）
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

const UPSTREAM_ORIGIN = "https://httpbin.org";
const UPSTREAM_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_RESPONSE_BYTES = 128 * 1024;
const MAX_QUERY_LENGTH = 512;
const HTTPBIN_LIMIT = 30;

/** 演示用端点白名单（NetTest 页只用 /get 与 /post，其余留作后续演示） */
const ALLOWED_PATHS = new Set(["/get", "/post", "/anything", "/headers", "/uuid"]);

/** 只透传这两种请求体类型；其余一律按 JSON 处理 */
const ALLOWED_CONTENT_TYPES = new Set(["application/json", "application/x-www-form-urlencoded"]);

function errorResponse(message: string, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(
    { httpError: message },
    { status, headers: { "cache-control": "no-store", ...extraHeaders } },
  );
}

async function handle(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const upstreamPath = pathname.replace(/^\/api\/httpbin/, "") || "/";

  if (!ALLOWED_PATHS.has(upstreamPath)) {
    return errorResponse(`blocked httpbin path: ${upstreamPath}`, 403);
  }
  if (search.length > MAX_QUERY_LENGTH) {
    return errorResponse("query too long", 414);
  }

  const ip = clientIp(request.headers);
  if (ip !== null) {
    const limit = await checkRateLimit(
      `httpbin:${ip}`,
      Math.min(HTTPBIN_LIMIT, env.RATE_LIMIT_MAX_REQUESTS || HTTPBIN_LIMIT),
      env.RATE_LIMIT_WINDOW_MS,
    );
    if (!limit.allowed) {
      return errorResponse("rate limited", 429, {
        "retry-after": String(limit.retryAfterSeconds),
      });
    }
  }

  const isPost = request.method === "POST";
  let body: string | undefined;
  let headers: Record<string, string> | undefined;
  if (isPost) {
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return errorResponse("request body too large", 413);
    }
    try {
      body = await readStreamTextWithCap(request.body, MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return errorResponse("request body too large", 413);
      }
      throw error;
    }
    const requested = (request.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
    headers = {
      "content-type": ALLOWED_CONTENT_TYPES.has(requested) ? requested : "application/json",
    };
  }

  const started = Date.now();
  try {
    const response = await fetch(new URL(upstreamPath + search, UPSTREAM_ORIGIN), {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const text = await readTextWithCap(response, MAX_RESPONSE_BYTES);
    logger.info("httpbin.proxy", {
      method: request.method,
      path: upstreamPath,
      upstreamStatus: response.status,
      upstreamMs: Date.now() - started,
    });
    return new NextResponse(text, {
      status: response.status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof BodyTooLargeError
        ? "upstream response too large"
        : error instanceof Error
          ? error.message
          : String(error);
    logger.warn("httpbin.proxy.error", { path: upstreamPath, message });
    return errorResponse(message, error instanceof BodyTooLargeError ? 502 : 200);
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
