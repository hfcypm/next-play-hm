import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * /api/httpbin 回归：这是全站唯一的通用 HTTP 出口，必须是「受限代理」——
 * 主机固定、路径白名单、请求体/响应体/查询串上限、限流。
 */

const { GET, POST } = await import("./route");

const fetchMock = vi.fn<typeof fetch>();

function req(
  path: string,
  init: {
    method?: "GET" | "POST";
    body?: string;
    contentType?: string;
    headers?: Record<string, string>;
  } = {},
): NextRequest {
  const headers = new Headers(init.headers);
  if (init.contentType !== undefined) {
    headers.set("content-type", init.contentType);
  }
  const method = init.method ?? "GET";
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    method,
    headers,
    ...(method === "POST" ? { body: init.body ?? "" } : {}),
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("httpbin 代理", () => {
  it("GET：只回源到 httpbin.org，查询串透传，响应原样返回", async () => {
    fetchMock.mockResolvedValue(new Response('{"url":"https://httpbin.org/get"}', { status: 200 }));
    const res = await GET(req("/api/httpbin/get?platform=Web&module=next-play"));

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://httpbin.org/get?platform=Web&module=next-play",
    );
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("GET");
    expect(init?.redirect).toBe("error");
    expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe('{"url":"https://httpbin.org/get"}');
  });

  it("上游非 2xx：状态码原样透传（演示页要展示状态码）", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 418 }));
    expect((await GET(req("/api/httpbin/get"))).status).toBe(418);
  });

  it("POST：JSON body 原样转发", async () => {
    fetchMock.mockResolvedValue(new Response('{"json":{"name":"Wendell"}}'));
    const res = await POST(
      req("/api/httpbin/post", {
        method: "POST",
        body: '{"name":"Wendell","framework":"next-play"}',
        contentType: "application/json",
      }),
    );
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"name":"Wendell","framework":"next-play"}');
    expect((init?.headers as Record<string, string>)["content-type"]).toBe("application/json");
    expect(res.status).toBe(200);
  });

  it("POST：未知 content-type 归一为 application/json（不把任意头透传给上游）", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    await POST(req("/api/httpbin/post", { method: "POST", body: "x=1", contentType: "text/xml" }));
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>)["content-type"]).toBe(
      "application/json",
    );
  });

  it("白名单外路径 → 403，不回源", async () => {
    for (const path of [
      "/api/httpbin/redirect/3",
      "/api/httpbin/delay/10",
      "/api/httpbin/stream/100",
    ]) {
      const res = await GET(req(path));
      expect(res.status, path).toBe(403);
      expect(await res.json()).toMatchObject({ httpError: expect.stringContaining("blocked") });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("请求体超限 → 413，不回源", async () => {
    const res = await POST(
      req("/api/httpbin/post", {
        method: "POST",
        body: "x".repeat(17 * 1024),
        contentType: "application/json",
      }),
    );
    expect(res.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("查询串超长 → 414，不回源", async () => {
    const res = await GET(req(`/api/httpbin/get?q=${"a".repeat(600)}`));
    expect(res.status).toBe(414);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("上游响应超限 → 502（不让代理变成放大器）", async () => {
    fetchMock.mockResolvedValue(new Response("x".repeat(200 * 1024)));
    const res = await GET(req("/api/httpbin/get"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ httpError: "upstream response too large" });
  });

  it("网络失败 → 200 + httpError（演示页统一展示错误文本）", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const res = await GET(req("/api/httpbin/get"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ httpError: "fetch failed" });
  });

  it("限流：同一 IP 超配额 → 429 + retry-after", async () => {
    vi.resetModules();
    vi.stubEnv("RATE_LIMIT_MAX_REQUESTS", "1");
    const { GET: limited } = await import("./route");
    fetchMock.mockResolvedValue(new Response("{}"));
    const headers = { "x-forwarded-for": "203.0.113.7" };

    expect((await limited(req("/api/httpbin/get", { headers }))).status).toBe(200);
    const blocked = await limited(req("/api/httpbin/get", { headers }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
