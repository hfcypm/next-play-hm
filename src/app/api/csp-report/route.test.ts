import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * /api/csp-report 回归：Report-Only 阶段的「眼睛」。
 * 重点：两种上报格式都归一、query 一律剥离（可能带 token）、体积上限与限流。
 */

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() },
}));

const { POST } = await import("./route");

function post(body: string, headers?: Record<string, string>): NextRequest {
  return new NextRequest(new URL("/api/csp-report", "http://localhost:3000"), {
    method: "POST",
    headers: { "content-type": "application/csp-report", ...headers },
    body,
  });
}

beforeEach(() => {
  warn.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("/api/csp-report", () => {
  it("旧格式 application/csp-report → 204，记录违规", async () => {
    const res = await POST(
      post(
        JSON.stringify({
          "csp-report": {
            "document-uri": "https://play.example/tree/1",
            "violated-directive": "script-src-elem",
            "blocked-uri": "https://cdn.example/x.js",
            disposition: "report",
            "status-code": 200,
          },
        }),
      ),
    );
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledWith("csp.violation", {
      documentUri: "https://play.example/tree/1",
      directive: "script-src-elem",
      blockedUri: "https://cdn.example/x.js",
      disposition: "report",
      statusCode: 200,
    });
  });

  it("新格式 application/reports+json（数组 + body）→ 204", async () => {
    const res = await POST(
      post(
        JSON.stringify([
          {
            type: "csp-violation",
            body: {
              documentURL: "https://play.example/",
              effectiveDirective: "img-src",
              blockedURL: "data:image/svg+xml",
              disposition: "enforce",
            },
          },
        ]),
        { "content-type": "application/reports+json" },
      ),
    );
    expect(res.status).toBe(204);
    expect(warn).toHaveBeenCalledWith(
      "csp.violation",
      expect.objectContaining({ directive: "img-src", blockedUri: "data:image/svg+xml" }),
    );
  });

  it("query 一律剥离，字段超长截断（可能带 token / 内嵌数据）", async () => {
    await POST(
      post(
        JSON.stringify({
          "csp-report": {
            "document-uri": "https://play.example/article?token=secret&uid=1",
            "blocked-uri": "https://cdn.example/x.js?sig=abc",
            "violated-directive": "x".repeat(1000),
          },
        }),
      ),
    );
    const fields = warn.mock.calls[0]?.[1] as Record<string, string>;
    expect(fields.documentUri).toBe("https://play.example/article");
    expect(fields.blockedUri).toBe("https://cdn.example/x.js");
    expect(fields.directive).toHaveLength(300);
    expect(JSON.stringify(fields)).not.toContain("secret");
  });

  it("非法 JSON → 400", async () => {
    expect((await POST(post("{not json"))).status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
  });

  it("合法 JSON 但不是对象（如字符串 / null）→ 204 且不记录", async () => {
    expect((await POST(post('"x"'))).status).toBe(204);
    expect((await POST(post("null"))).status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("超过 16KB → 413", async () => {
    const res = await POST(
      post(JSON.stringify({ "csp-report": { "blocked-uri": "x".repeat(20_000) } })),
    );
    expect(res.status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
  });

  it("限流：同一 IP 超配额 → 429", async () => {
    vi.resetModules();
    vi.stubEnv("RATE_LIMIT_MAX_REQUESTS", "1");
    const { POST: limited } = await import("./route");
    const headers = { "x-forwarded-for": "203.0.113.7" };
    expect((await limited(post("{}", headers))).status).toBe(204);
    expect((await limited(post("{}", headers))).status).toBe(429);
  });
});
