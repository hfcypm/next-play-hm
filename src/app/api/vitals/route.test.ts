import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * /api/vitals 回归：只接受「已知指标名 + 有限数值」，path 去掉 query。
 */

const { info } = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { debug: vi.fn(), info, warn: vi.fn(), error: vi.fn() },
}));

const { POST } = await import("./route");

function post(body: string, headers?: Record<string, string>): NextRequest {
  return new NextRequest(new URL("/api/vitals", "http://localhost:3000"), {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

beforeEach(() => {
  info.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("/api/vitals", () => {
  it("已知指标 → 204，记录名称 / 数值 / 评级 / 去掉 query 的路径", async () => {
    const res = await POST(
      post(
        JSON.stringify({
          name: "LCP",
          value: 1234.56789,
          rating: "good",
          navigationType: "navigate",
          navigationURL: "https://play.example/tree/1?from=home",
        }),
      ),
    );
    expect(res.status).toBe(204);
    expect(info).toHaveBeenCalledWith("web-vitals", {
      name: "LCP",
      value: 1234.568,
      rating: "good",
      navigationType: "navigate",
      path: "https://play.example/tree/1",
    });
  });

  it("缺少可选字段仍然接受", async () => {
    expect((await POST(post(JSON.stringify({ name: "CLS", value: 0 })))).status).toBe(204);
    expect(info).toHaveBeenCalledWith(
      "web-vitals",
      expect.objectContaining({ name: "CLS", value: 0 }),
    );
  });

  it("未知指标名 → 400", async () => {
    expect((await POST(post(JSON.stringify({ name: "FID", value: 1 })))).status).toBe(400);
    expect((await POST(post(JSON.stringify({ value: 1 })))).status).toBe(400);
    expect(info).not.toHaveBeenCalled();
  });

  it("数值不是有限数字 → 400", async () => {
    for (const value of ["1", null, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect((await POST(post(JSON.stringify({ name: "INP", value })))).status, String(value)).toBe(
        400,
      );
    }
    expect(info).not.toHaveBeenCalled();
  });

  it("非法 JSON / 非对象 → 400", async () => {
    expect((await POST(post("{oops"))).status).toBe(400);
    expect((await POST(post("42"))).status).toBe(400);
  });

  it("超过 4KB → 413", async () => {
    const res = await POST(post(JSON.stringify({ name: "LCP", value: 1, pad: "x".repeat(5000) })));
    expect(res.status).toBe(413);
  });

  it("限流：同一 IP 超配额 → 429", async () => {
    vi.resetModules();
    vi.stubEnv("RATE_LIMIT_MAX_REQUESTS", "1");
    const { POST: limited } = await import("./route");
    const headers = { "x-forwarded-for": "203.0.113.7" };
    const body = JSON.stringify({ name: "FCP", value: 1 });
    expect((await limited(post(body, headers))).status).toBe(204);
    expect((await limited(post(body, headers))).status).toBe(429);
  });
});
