import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { buildCsp } from "@/lib/security/csp";

/*
 * Proxy（Next 16 起 middleware 更名为 proxy）：在路由渲染前统一做三件事。
 *
 * 1. CSP + nonce：每请求生成一次性 nonce，写进请求头（Next 渲染时自动挂到它生成的
 *    脚本上）与响应头。模式由 CSP_MODE 控制：
 *      report-only（默认）→ 只上报不拦截，灰度期用 /api/csp-report 观察误拦
 *      enforce            → 真正拦截
 *      off                → 不下发
 *    注意：nonce CSP 要求页面动态渲染（静态页无法注入 nonce）——这是本项目
 *    不启用 cacheComponents 静态壳模型的第二个原因（第一个是 cookie 语言）。
 * 2. x-request-id：全链路日志关联 ID（客户端可自带，否则生成）。
 * 3. HSTS：仅生产。
 *
 * API 路由不需要 CSP，但需要 request-id，所以 matcher 覆盖 /api/*，函数内按路径分流。
 */

const CSP_REPORT_URI = "/api/csp-report";

export function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const isDev = process.env.NODE_ENV === "development";

  const nonce = btoa(crypto.randomUUID());
  const csp =
    isApi || env.CSP_MODE === "off" ? null : buildCsp({ nonce, isDev, reportUri: CSP_REPORT_URI });
  const cspHeader =
    env.CSP_MODE === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);
  if (csp !== null) {
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set(cspHeader, csp);
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("x-request-id", requestId);
  if (csp !== null) {
    response.headers.set(cspHeader, csp);
  }
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload",
    );
  }
  return response;
}

export const config = {
  matcher: [
    {
      // 页面路由：排除静态资源与元数据文件；预取请求不带 CSP（预取拿到的是 RSC 载荷，不是文档）
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    { source: "/api/:path*" },
  ],
};
