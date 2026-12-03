import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Sentry 接入口回归：未配置 DSN 时零初始化（SDK 不加载），
 * 配置后只 init 一次；未初始化时 captureServerError 直接返回。
 */

const { init, captureException } = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock("@sentry/nextjs", () => ({ init, captureException }));

type SentryModule = typeof import("./sentry");

async function load(envOverrides: Record<string, string> = {}): Promise<SentryModule> {
  vi.resetModules();
  for (const [key, value] of Object.entries(envOverrides)) {
    vi.stubEnv(key, value);
  }
  return import("./sentry");
}

beforeEach(() => {
  init.mockReset();
  captureException.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("initSentryServer", () => {
  it("未配置 SENTRY_DSN → 不初始化", async () => {
    const { initSentryServer } = await load({ SENTRY_DSN: "" });
    initSentryServer();
    expect(init).not.toHaveBeenCalled();
  });

  it("配置 DSN → 初始化一次（重复调用幂等）", async () => {
    const { initSentryServer } = await load({
      SENTRY_DSN: "https://key@sentry.example/1",
      VERCEL_ENV: "preview",
      VERCEL_GIT_COMMIT_SHA: "abc123",
    });
    initSentryServer();
    initSentryServer();
    expect(init).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith({
      dsn: "https://key@sentry.example/1",
      environment: "preview",
      release: "abc123",
      tracesSampleRate: 0.1,
    });
  });
});

describe("captureServerError", () => {
  it("未初始化 → 不上报", async () => {
    const { captureServerError } = await load({ SENTRY_DSN: "" });
    captureServerError(new Error("x"), { path: "/" });
    expect(captureException).not.toHaveBeenCalled();
  });

  it("已初始化 → captureException 带 extra 上下文", async () => {
    const { captureServerError, initSentryServer } = await load({
      SENTRY_DSN: "https://key@sentry.example/1",
    });
    initSentryServer();
    const error = new Error("boom");
    captureServerError(error, { method: "GET", path: "/tree/1" });
    expect(captureException).toHaveBeenCalledWith(error, {
      extra: { method: "GET", path: "/tree/1" },
    });
  });
});
