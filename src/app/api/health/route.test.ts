import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * /api/health 回归：浅检查零上游开销；深检查探测上游并区分 ok / degraded；
 * 深检查单独限流（它会真实回源）。
 */

const { GET } = await import("./route");

const fetchMock = vi.fn<typeof fetch>();

function req(query = "", headers?: Record<string, string>): NextRequest {
  return new NextRequest(new URL(`/api/health${query}`, "http://localhost:3000"), { headers });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("/api/health", () => {
  it("浅检查：200 ok，零上游开销，no-store", async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { status: string; timestamp: string; uptimeSeconds: number };
    expect(body.status).toBe("ok");
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("深检查：上游 200 JSON → 200 ok + 探测详情", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: 0, errorMsg: "", data: [] }));
    const res = await GET(req("?deep=1"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      upstream: { ok: boolean; status: number };
    };
    expect(body.status).toBe("ok");
    expect(body.upstream).toMatchObject({ ok: true, status: 200 });
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/banner/json");
  });

  it("深检查：上游非 2xx → 503 degraded", async () => {
    fetchMock.mockResolvedValue(json({ message: "bad gateway" }, 502));
    const res = await GET(req("?deep=1"));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({
      status: "degraded",
      upstream: { ok: false, status: 502 },
    });
  });

  it("深检查：上游 200 但不是 JSON（WAF 拦截页）→ 503 degraded", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>blocked</html>", { headers: { "content-type": "text/html" } }),
    );
    const res = await GET(req("?deep=1"));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ status: "degraded", upstream: { ok: false } });
  });

  it("深检查：网络失败 → 503 degraded + 错误信息，不重试（探针只发一次）", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const res = await GET(req("?deep=1"));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({
      status: "degraded",
      upstream: { ok: false, error: expect.stringContaining("fetch failed") },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("deep 只认精确的 1（其它取值一律按浅检查处理）", async () => {
    const res = await GET(req("?deep=true"));
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("深检查限流：同一 IP 超配额 → 429，且不再回源", async () => {
    vi.resetModules();
    vi.stubEnv("RATE_LIMIT_MAX_REQUESTS", "1");
    const { GET: limited } = await import("./route");
    fetchMock.mockResolvedValue(json({ errorCode: 0, errorMsg: "", data: [] }));
    const headers = { "x-forwarded-for": "203.0.113.7" };

    expect((await limited(req("?deep=1", headers))).status).toBe(200);
    const blocked = await limited(req("?deep=1", headers));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).not.toBeNull();
    expect(await blocked.json()).toMatchObject({ status: "rate_limited" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 浅检查不受深检查配额影响
    expect((await limited(req("", headers))).status).toBe(200);
  });
});
