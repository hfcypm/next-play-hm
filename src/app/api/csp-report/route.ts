import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { readStreamTextWithCap } from "@/lib/http/read-body";
import { logger } from "@/lib/observability/logger";
import { checkRateLimit, clientIp } from "@/lib/observability/rate-limit";

/*
 * CSP 违规上报：Report-Only 阶段的「眼睛」。
 * 浏览器以 application/csp-report（旧）或 application/reports+json（新）POST，
 * 两种载荷都归一为同一结构后打日志；据此修掉误拦再把 CSP_MODE 切到 enforce。
 * 只记必要字段，且 document-uri / blocked-uri 一律去掉 query（可能带 token）。
 */

export const runtime = "nodejs";

const MAX_REPORT_BYTES = 16 * 1024;
const REPORT_LIMIT = 30;

interface NormalizedReport {
  documentUri?: string;
  /** 违规指令：旧格式取 violated-directive，新格式取 effectiveDirective（两者语义一致） */
  directive?: string;
  blockedUri?: string;
  disposition?: string;
  statusCode?: number;
}

function stripQuery(value: unknown): string | undefined {
  if (typeof value !== "string" || value === "") {
    return undefined;
  }
  const [withoutQuery] = value.split("?");
  return (withoutQuery ?? value).slice(0, 300);
}

function normalize(payload: unknown): NormalizedReport | null {
  const first = Array.isArray(payload) ? payload[0] : payload;
  if (typeof first !== "object" || first === null) {
    return null;
  }
  const record = first as Record<string, unknown>;
  // 新格式：{ body: {...} }；旧格式：{ "csp-report": {...} }
  const report = (record.body ?? record["csp-report"] ?? record) as Record<string, unknown>;
  if (typeof report !== "object" || report === null) {
    return null;
  }
  return {
    documentUri: stripQuery(report["document-uri"] ?? report.documentURL),
    directive: stripQuery(
      report["violated-directive"] ??
        report.violatedDirective ??
        report["effective-directive"] ??
        report.effectiveDirective,
    ),
    blockedUri: stripQuery(report["blocked-uri"] ?? report.blockedURL),
    disposition: stripQuery(report.disposition),
    statusCode: typeof report["status-code"] === "number" ? report["status-code"] : undefined,
  };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = clientIp(request.headers);
  if (ip !== null) {
    const limit = await checkRateLimit(
      `csp:${ip}`,
      Math.min(REPORT_LIMIT, env.RATE_LIMIT_MAX_REQUESTS || REPORT_LIMIT),
      env.RATE_LIMIT_WINDOW_MS,
    );
    if (!limit.allowed) {
      return new NextResponse(null, { status: 429 });
    }
  }

  let text: string;
  try {
    text = await readStreamTextWithCap(request.body, MAX_REPORT_BYTES);
  } catch {
    return new NextResponse(null, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const report = normalize(payload);
  if (report !== null) {
    logger.warn("csp.violation", { ...report });
  }
  return new NextResponse(null, { status: 204 });
}
