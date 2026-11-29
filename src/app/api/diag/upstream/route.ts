import { NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { WAN_ERROR_KIND, WanError } from "@/lib/wan/error";

/*
 * 上游连通性诊断（临时工具端点）：部署后访问 /api/diag/upstream，
 * 返回 Vercel 函数视角下的运行区域与 wanandroid 实际可达性——
 * 用于区分「区域配置未生效 / 上游 WAF 拦境外 IP / 超时」三种故障。
 * 诊断完成后可删除此文件。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const target = new URL("/banner/json", env.WAN_BASE_URL).toString();
  const started = Date.now();
  let upstream: Record<string, unknown>;
  try {
    const response = await fetch(target, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
    });
    const body = await response.text();
    upstream = {
      ok: response.ok,
      status: response.status,
      latencyMs: Date.now() - started,
      bodyHead: body.slice(0, 120),
    };
  } catch (error) {
    const wan = WanError.from(error);
    upstream = {
      ok: false,
      latencyMs: Date.now() - started,
      errorKind: wan.kind,
      kindLabel:
        wan.kind === WAN_ERROR_KIND.TIMEOUT
          ? "超时"
          : wan.kind === WAN_ERROR_KIND.NETWORK
            ? "连接失败/被重置"
            : wan.kind,
      errorMessage: wan.message,
    };
  }

  return NextResponse.json({
    // Vercel 注入：函数实际运行区域（验证 vercel.json 的 hkg1 是否生效）
    vercelRegion: process.env.VERCEL_REGION ?? "非 Vercel 环境/未知",
    upstreamHost: new URL(env.WAN_BASE_URL).host,
    upstream,
  });
}
