import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * /api/reader 集成测试：SSRF 边界（白名单 / 私网 DNS / 重定向复检）、
 * 体积上限、内容提炼与按 URL 缓存。上游 fetch 与 DNS 全程 mock。
 */

const { unstable_cache } = vi.hoisted(() => ({
  // 透传：只验证缓存键与参数，缓存行为本身由 Next 负责
  unstable_cache: vi.fn((fn: (...args: never[]) => unknown) => fn),
}));
vi.mock("next/cache", () => ({ unstable_cache }));

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup }));

vi.stubEnv("READER_MAX_HTML_BYTES", "20000");

const { GET } = await import("./route");

const fetchMock = vi.fn<typeof fetch>();

const longText = "正".repeat(260);

function html(body: string): Response {
  return new Response(`<!doctype html><html><head><title>t</title></head><body>${body}</body>`, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function req(query: string, headers?: Record<string, string>): NextRequest {
  return new NextRequest(new URL(`/api/reader${query}`, "http://localhost:3000"), { headers });
}

const ALLOWED = "https://www.wanandroid.com/blog/show/1";

beforeEach(() => {
  fetchMock.mockReset();
  lookup.mockReset();
  lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  unstable_cache.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("URL 与主机策略", () => {
  it("非法 / 私网 / 非 http(s) URL → 400，不触碰 DNS 与网络", async () => {
    for (const query of [
      "?url=",
      "?url=javascript:alert(1)",
      "?url=http://127.0.0.1/",
      "?url=http://169.254.169.254/latest/meta-data/",
      "?url=http://localhost:3000/",
      "?url=https://user:pass@www.wanandroid.com/",
    ]) {
      const res = await GET(req(query));
      expect(res.status, query).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "invalid url" });
    }
    expect(lookup).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("主机不在白名单 → 失败（客户端回退 iframe），不解析 DNS、不抓取", async () => {
    const res = await GET(req("?url=https://evil.example/a"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: false,
      error: "host not allowlisted: evil.example",
    });
    expect(lookup).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("白名单主机但 DNS 解析到私网地址（DNS rebinding）→ 拒绝，不抓取", async () => {
    lookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toMatchObject({
      ok: false,
      error: expect.stringContaining("non-public"),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("DNS 解析失败 → 失败", async () => {
    lookup.mockRejectedValue(new Error("ENOTFOUND"));
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toMatchObject({ ok: false, error: expect.stringContaining("dns") });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("抓取与提炼", () => {
  it("成功：返回白名单节点树（script 剔除、相对地址按最终 URL 绝对化）", async () => {
    fetchMock.mockResolvedValue(
      html(
        `<article><p>${longText}</p><script>alert(1)</script><img src="/img/a.png"><a href="/post/2">链接</a></article>`,
      ),
    );
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    const body = (await res.json()) as { ok: boolean; nodes: unknown[] };
    expect(body.ok).toBe(true);
    const text = JSON.stringify(body.nodes);
    expect(text).toContain(longText);
    expect(text).not.toContain("alert");
    expect(text).toContain("https://www.wanandroid.com/img/a.png");
    expect(text).toContain("https://www.wanandroid.com/post/2");
  });

  it("手动跟随重定向：每一跳都重新过白名单", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://mp.weixin.qq.com/s/abc" },
        }),
      )
      .mockResolvedValueOnce(
        html(`<div id="js_content"><p>${longText}</p><img src="x.png"></div>`),
      );

    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    const body = (await res.json()) as { ok: boolean; nodes: unknown[] };
    expect(body.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // 相对地址按「最终 URL」绝对化，而不是原始 URL
    expect(JSON.stringify(body.nodes)).toContain("https://mp.weixin.qq.com/s/x.png");
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("重定向到白名单外主机 → 拒绝，不再抓取", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "https://evil.example/x" } }),
    );
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toEqual({
      ok: false,
      error: "redirect to a non-allowlisted host",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("重定向到私网地址 → 拒绝", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }),
    );
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toMatchObject({ ok: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("非 HTML 响应 → 失败", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"a":1}', { headers: { "content-type": "application/json" } }),
    );
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toMatchObject({
      ok: false,
      error: expect.stringContaining("not html"),
    });
  });

  it("响应体超过上限 → 流式中止并失败", async () => {
    fetchMock.mockResolvedValue(html(`<article><p>${"正".repeat(20000)}</p></article>`));
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toEqual({ ok: false, error: "document too large" });
  });

  it("正文过短（CSR 空壳）→ 失败，客户端回退 iframe", async () => {
    fetchMock.mockResolvedValue(html("<article><p>加载中</p></article>"));
    const res = await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(await res.json()).toEqual({ ok: false, error: "content too short" });
  });

  it("按 URL 缓存：unstable_cache 的键与 TTL", async () => {
    fetchMock.mockResolvedValue(html(`<article><p>${longText}</p></article>`));
    await GET(req(`?url=${encodeURIComponent(ALLOWED)}`));
    expect(unstable_cache).toHaveBeenCalledWith(expect.any(Function), ["reader", ALLOWED], {
      revalidate: 3600,
      tags: ["reader"],
    });
  });
});

describe("限流", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("同一 IP 超配额 → 429", async () => {
    vi.resetModules();
    vi.stubEnv("RATE_LIMIT_MAX_REQUESTS", "1");
    const { GET: limited } = await import("./route");
    fetchMock.mockResolvedValue(html(`<article><p>${longText}</p></article>`));
    const headers = { "x-forwarded-for": "203.0.113.7" };

    expect((await limited(req(`?url=${encodeURIComponent(ALLOWED)}`, headers))).status).toBe(200);
    const blocked = await limited(req(`?url=${encodeURIComponent(ALLOWED)}`, headers));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ ok: false, error: "rate limited" });
  });
});
