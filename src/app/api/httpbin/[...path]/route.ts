import { NextResponse, type NextRequest } from "next/server";

/*
 * httpbin 代理：/api/httpbin/<path> —— 供 Lab 网络测试页演示三种请求用法
 * （GET 原始响应 / GET 泛型解析 / POST JSON），与鸿蒙 NetTest 页对齐。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const upstreamPath = (pathname.replace(/^\/api\/httpbin/, "") || "/") + search;

  try {
    const response = await fetch(new URL(upstreamPath, "https://httpbin.org"), {
      method: request.method,
      headers:
        request.method === "POST"
          ? { "content-type": request.headers.get("content-type") ?? "application/json" }
          : undefined,
      body: request.method === "POST" ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const text = await response.text();
    return new NextResponse(text, {
      status: response.status,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  } catch (error) {
    return NextResponse.json(
      { httpError: error instanceof Error ? error.message : String(error) },
      { status: 200 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
