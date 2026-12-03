import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Proxy 回归：nonce CSP 的接线（请求头 + 响应头成对）、模式切换、
 * API 路由不下发 CSP、request-id 透传、HSTS 仅生产。
 */

type ProxyFn = (request: NextRequest) => Response;

async function loadProxy(envOverrides: Record<string, string> = {}): Promise<ProxyFn> {
  vi.resetModules();
  for (const [key, value] of Object.entries(envOverrides)) {
    vi.stubEnv(key, value);
  }
  const { proxy } = await import("./proxy");
  return proxy as unknown as ProxyFn;
}

function req(path: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"), { headers });
}

function cspOf(response: Response, name: string): string | null {
  return response.headers.get(name);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("proxy：CSP", () => {
  it("默认 report-only：响应头与请求头都带同一份 CSP，且含一次性 nonce", async () => {
    const proxy = await loadProxy();
    const response = proxy(req("/"));

    const responseCsp = cspOf(response, "Content-Security-Policy-Report-Only");
    expect(responseCsp).not.toBeNull();
    expect(responseCsp).toContain("'strict-dynamic'");
    expect(responseCsp).toContain("report-uri /api/csp-report");
    // 响应与「转发给渲染层的请求头」必须是同一份策略，nonce 也要一致
    expect(cspOf(response, "x-middleware-request-content-security-policy-report-only")).toBe(
      responseCsp,
    );
    const nonce = /'nonce-([^']+)'/.exec(responseCsp ?? "")?.[1];
    expect(nonce).toBeTruthy();
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    // 绝不能在 enforce 模式下误发 Report-Only 之外的第二份策略
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });

  it("每个请求的 nonce 都不同（一次性）", async () => {
    const proxy = await loadProxy();
    const first = /'nonce-([^']+)'/.exec(
      cspOf(proxy(req("/")), "Content-Security-Policy-Report-Only") ?? "",
    )?.[1];
    const second = /'nonce-([^']+)'/.exec(
      cspOf(proxy(req("/")), "Content-Security-Policy-Report-Only") ?? "",
    )?.[1];
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(first).not.toBe(second);
  });

  it("CSP_MODE=enforce → 下发 Content-Security-Policy", async () => {
    const proxy = await loadProxy({ CSP_MODE: "enforce" });
    const response = proxy(req("/"));
    expect(response.headers.get("Content-Security-Policy")).toContain("'strict-dynamic'");
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toBeNull();
    expect(response.headers.get("x-middleware-request-content-security-policy")).toContain(
      "'strict-dynamic'",
    );
  });

  it("CSP_MODE=off → 完全不下发 CSP，也不传 nonce", async () => {
    const proxy = await loadProxy({ CSP_MODE: "off" });
    const response = proxy(req("/"));
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-nonce")).toBeNull();
  });

  it("非法 CSP_MODE → 启动期即报错（env.ts 的 zod 校验）", async () => {
    vi.resetModules();
    vi.stubEnv("CSP_MODE", "strict");
    await expect(import("./proxy")).rejects.toThrow();
  });

  it("API 路由不下发 CSP（JSON 响应不需要），但仍有 request-id", async () => {
    const proxy = await loadProxy();
    const response = proxy(req("/api/wan/banner/json"));
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toBeNull();
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });
});

describe("proxy：request-id 与 HSTS", () => {
  it("客户端自带的 x-request-id 原样透传（响应与转发请求头一致）", async () => {
    const proxy = await loadProxy();
    const response = proxy(req("/", { "x-request-id": "trace-123" }));
    expect(response.headers.get("x-request-id")).toBe("trace-123");
    expect(response.headers.get("x-middleware-request-x-request-id")).toBe("trace-123");
  });

  it("没有 x-request-id → 生成一个 UUID", async () => {
    const proxy = await loadProxy();
    const id = proxy(req("/")).headers.get("x-request-id") ?? "";
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("非生产环境不下发 HSTS", async () => {
    const proxy = await loadProxy({ NODE_ENV: "test" });
    expect(proxy(req("/")).headers.get("Strict-Transport-Security")).toBeNull();
  });

  it("生产环境下发 HSTS", async () => {
    const proxy = await loadProxy({ NODE_ENV: "production" });
    expect(proxy(req("/")).headers.get("Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
  });
});

describe("proxy：matcher 配置", () => {
  it("页面路由排除 API / 静态资源 / 元数据，并跳过预取；API 单独一条", async () => {
    const { config } = await import("./proxy");
    const matchers = config.matcher as { source: string; missing?: unknown[] }[];
    expect(matchers).toHaveLength(2);
    const page = matchers[0];
    expect(page?.source).toContain(
      "(?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest)",
    );
    expect(page?.missing).toEqual([
      { type: "header", key: "next-router-prefetch" },
      { type: "header", key: "purpose", value: "prefetch" },
    ]);
    expect(matchers[1]?.source).toBe("/api/:path*");
  });
});
