import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * 服务端 instrumentation 回归：
 * - 未配置 DSN 时不加载 Sentry
 * - onRequestError 统一打结构化日志，且绝不记录 headers（可能含 cookie）与请求体
 */

const { error, info } = vi.hoisted(() => ({ error: vi.fn(), info: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { debug: vi.fn(), info, warn: vi.fn(), error },
  errorSummary: (e: unknown) => ({ message: e instanceof Error ? e.message : String(e) }),
}));

const { initSentryServer, captureServerError } = vi.hoisted(() => ({
  initSentryServer: vi.fn(),
  captureServerError: vi.fn(),
}));
vi.mock("@/lib/observability/sentry", () => ({ initSentryServer, captureServerError }));

const { onRequestError, register } = await import("./instrumentation");

const request = {
  method: "GET",
  path: "/tree/60",
  headers: { cookie: "wan_auth=secret", authorization: "Bearer x" },
};
const context = {
  routerKind: "App Router",
  routePath: "/tree/[chapterId]",
  routeType: "render",
  renderSource: "react-server-components",
  revalidateReason: undefined,
};

beforeEach(() => {
  error.mockReset();
  info.mockReset();
  initSentryServer.mockReset();
  captureServerError.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("register", () => {
  it("非 Node 运行时 → 直接返回", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("SENTRY_DSN", "https://key@sentry.example/1");
    await register();
    expect(initSentryServer).not.toHaveBeenCalled();
  });

  it("未配置 SENTRY_DSN → 不加载 SDK", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", "");
    await register();
    expect(initSentryServer).not.toHaveBeenCalled();
  });

  it("Node 运行时 + 配置了 DSN → 初始化", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", "https://key@sentry.example/1");
    await register();
    expect(initSentryServer).toHaveBeenCalledTimes(1);
  });
});

describe("onRequestError", () => {
  it("打结构化日志：事件名 + 错误摘要 + 路由上下文，不含 headers", async () => {
    vi.stubEnv("SENTRY_DSN", "");
    await onRequestError(
      Object.assign(new Error("boom"), { digest: "d-1" }),
      request as never,
      context as never,
    );
    expect(error).toHaveBeenCalledWith("server.request_error", {
      message: "boom",
      method: "GET",
      path: "/tree/60",
      routerKind: "App Router",
      routePath: "/tree/[chapterId]",
      routeType: "render",
      renderSource: "react-server-components",
      revalidateReason: undefined,
    });
    const logged = JSON.stringify(error.mock.calls[0]);
    expect(logged).not.toContain("wan_auth");
    expect(logged).not.toContain("authorization");
    expect(captureServerError).not.toHaveBeenCalled();
  });

  it("配置了 DSN → 同步上报 Sentry", async () => {
    vi.stubEnv("SENTRY_DSN", "https://key@sentry.example/1");
    const err = new Error("boom");
    await onRequestError(err, request as never, context as never);
    expect(captureServerError).toHaveBeenCalledWith(err, {
      method: "GET",
      path: "/tree/60",
      ...context,
    });
  });
});
