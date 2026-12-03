import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { readStreamTextWithCap } from "@/lib/http/read-body";
import { logger } from "@/lib/observability/logger";
import { checkRateLimit, clientIp } from "@/lib/observability/rate-limit";

/*
 * Web Vitals 采集：客户端 WebVitals 组件经 sendBeacon 上报（TTFB/FCP/LCP/INP/CLS）。
 * 只接受「已知指标名 + 有限数值」，其余一律 400；path 去掉 query。
 */

export const runtime = "nodejs";

const MAX_BODY_BYTES = 4 * 1024;
const VITALS_LIMIT = 60;
const KNOWN_METRICS = new Set(["TTFB", "FCP", "LCP", "INP", "CLS"]);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = clientIp(request.headers);
  if (ip !== null) {
    const limit = await checkRateLimit(
      `vitals:${ip}`,
      Math.min(VITALS_LIMIT, env.RATE_LIMIT_MAX_REQUESTS || VITALS_LIMIT),
      env.RATE_LIMIT_WINDOW_MS,
    );
    if (!limit.allowed) {
      return new NextResponse(null, { status: 429 });
    }
  }

  let text: string;
  try {
    text = await readStreamTextWithCap(request.body, MAX_BODY_BYTES);
  } catch {
    return new NextResponse(null, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (typeof payload !== "object" || payload === null) {
    return new NextResponse(null, { status: 400 });
  }

  const { name, value, rating, navigationType, navigationURL } = payload as Record<string, unknown>;
  if (typeof name !== "string" || !KNOWN_METRICS.has(name)) {
    return new NextResponse(null, { status: 400 });
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return new NextResponse(null, { status: 400 });
  }

  logger.info("web-vitals", {
    name,
    value: Math.round(value * 1000) / 1000,
    rating: typeof rating === "string" ? rating : undefined,
    navigationType: typeof navigationType === "string" ? navigationType : undefined,
    path:
      typeof navigationURL === "string"
        ? (navigationURL.split("?")[0] ?? "").slice(0, 200)
        : undefined,
  });
  return new NextResponse(null, { status: 204 });
}
