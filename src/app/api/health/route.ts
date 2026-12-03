import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";
import { checkRateLimit, clientIp } from "@/lib/observability/rate-limit";
import { isJsonContentType, wanFetch } from "@/lib/wan/client";
import { wanEndpoints } from "@/lib/wan/endpoints";

/*
 * 健康检查（替代已删除的临时诊断端点 /api/diag/upstream）：
 * - 浅检查（默认）：只回进程状态，零上游开销，可被平台高频轮询
 * - 深检查（?deep=1）：5s 预算探测一次上游 /banner/json，用于区分
 *   「本服务正常但上游不可达」；上游异常时返回 503 + degraded
 * 深检查会真实回源，故单独限流。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 深检查的上游预算是 5s（PROBE_TIMEOUT_MS），函数时限留一倍余量 */
export const maxDuration = 10;

const PROBE_TIMEOUT_MS = 5000;
const DEEP_PROBE_LIMIT = 10;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const base = {
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  };
  const headers = { "cache-control": "no-store" };

  if (request.nextUrl.searchParams.get("deep") !== "1") {
    return NextResponse.json({ status: "ok", ...base }, { headers });
  }

  const ip = clientIp(request.headers);
  if (ip !== null) {
    const limit = await checkRateLimit(
      `health:${ip}`,
      Math.min(DEEP_PROBE_LIMIT, env.RATE_LIMIT_MAX_REQUESTS || DEEP_PROBE_LIMIT),
      env.RATE_LIMIT_WINDOW_MS,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { status: "rate_limited", ...base },
        { status: 429, headers: { ...headers, "retry-after": String(limit.retryAfterSeconds) } },
      );
    }
  }

  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const started = Date.now();
  try {
    const upstream = await wanFetch(wanEndpoints.banners(), {
      timeoutMs: PROBE_TIMEOUT_MS,
      retries: 0,
      requestId,
    });
    const ok = upstream.ok && isJsonContentType(upstream.contentType);
    const probe = { ok, status: upstream.status, latencyMs: Date.now() - started };
    logger.info("health.deep", { requestId, ...probe });
    return NextResponse.json(
      {
        status: ok ? "ok" : "degraded",
        ...base,
        region: process.env.VERCEL_REGION ?? null,
        upstream: probe,
      },
      { status: ok ? 200 : 503, headers },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn("health.deep.error", { requestId, message, latencyMs: Date.now() - started });
    return NextResponse.json(
      {
        status: "degraded",
        ...base,
        region: process.env.VERCEL_REGION ?? null,
        upstream: { ok: false, latencyMs: Date.now() - started, error: message },
      },
      { status: 503, headers },
    );
  }
}
