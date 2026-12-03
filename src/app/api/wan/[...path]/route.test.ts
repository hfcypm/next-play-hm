import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * /api/wan 代理集成测试：直接调用 Route Handler，mock 上游 fetch。
 * 覆盖：白名单、缓存分层、会话写回策略、错误透传、请求体上限、重试、限流。
 */

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag }));

// 请求体上限压到 64 字节，便于验证流式上限
vi.stubEnv("WAN_MAX_BODY_BYTES", "64");

const { GET, POST } = await import("./route");

const fetchMock = vi.fn<typeof fetch>();

function upstreamJson(
  body: unknown,
  init: { status?: number; setCookies?: string[]; contentType?: string } = {},
): Response {
  const headers = new Headers({ "content-type": init.contentType ?? "application/json" });
  for (const cookie of init.setCookies ?? []) {
    headers.append("set-cookie", cookie);
  }
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

function req(
  path: string,
  init: {
    method?: "GET" | "POST";
    cookie?: string;
    body?: string;
    contentType?: string;
    headers?: Record<string, string>;
  } = {},
): NextRequest {
  const headers = new Headers(init.headers);
  if (init.cookie !== undefined) {
    headers.set("cookie", `wan_auth=${encodeURIComponent(init.cookie)}`);
  }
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

function upstreamHeaders(): Record<string, string> {
  const headers = fetchMock.mock.calls.at(-1)?.[1]?.headers;
  return (headers ?? {}) as Record<string, string>;
}

function upstreamInit(): RequestInit & { next?: { revalidate?: number; tags?: string[] } } {
  const init = fetchMock.mock.calls.at(-1)?.[1];
  if (init === undefined) {
    throw new Error("fetch was not called");
  }
  return init as RequestInit & { next?: { revalidate?: number; tags?: string[] } };
}

const ok = { errorCode: 0, errorMsg: "", data: [] };

beforeEach(() => {
  fetchMock.mockReset();
  revalidateTag.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("白名单", () => {
  it("非业务域前缀 → 403 结构化错误，且不回源", async () => {
    const res = await GET(req("/api/wan/admin/secrets"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      wanError: { kind: "client", code: 403, message: "blocked upstream path: /admin" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("路径穿越（/article/../../admin）同样被规范化到白名单外", async () => {
    const res = await GET(req("/api/wan/article/../../admin"));
    expect(await res.json()).toMatchObject({ wanError: { code: 403 } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("主机逃逸（/api/wan//evil.example/...）被拒绝，绝不回源到第三方主机", async () => {
    const res = await GET(req("/api/wan//evil.example/article/list/0/json"));
    expect(await res.json()).toMatchObject({ wanError: { code: 403 } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("公共内容读（与登录态解耦）", () => {
  it("不转发 cookie、不回写 wan_auth、走数据缓存", async () => {
    fetchMock.mockResolvedValue(upstreamJson(ok));
    const res = await GET(req("/api/wan/banner/json", { cookie: "a=1" }));

    expect(upstreamHeaders().cookie).toBeUndefined();
    expect(upstreamInit().next).toEqual({
      revalidate: 120,
      tags: ["wan-public", "wan-public:/banner/json"],
    });
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-request-id")).not.toBeNull();
    expect(await res.json()).toEqual(ok);
  });

  it("匿名请求：上游没有 set-cookie → 不下发删除头", async () => {
    fetchMock.mockResolvedValue(upstreamJson(ok));
    const res = await GET(req("/api/wan/article/list/0/json?page_size=30"));
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("上游 200 但不是 JSON（WAF 拦截页）→ parse 错误 + 精准驱逐该路径缓存", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>blocked</html>", { headers: { "content-type": "text/html" } }),
    );
    const res = await GET(req("/api/wan/banner/json"));
    expect(await res.json()).toMatchObject({ wanError: { kind: "parse" } });
    expect(revalidateTag).toHaveBeenCalledWith("wan-public:/banner/json", { expire: 0 });
  });

  it("上游非 2xx → server/client 错误，不驱逐缓存（fetch 缓存本来就不存非 200）", async () => {
    fetchMock.mockResolvedValue(upstreamJson({ message: "boom" }, { status: 502 }));
    const res = await GET(req("/api/wan/banner/json"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ wanError: { kind: "server", code: 502 } });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("网络错误：幂等 GET 重试 2 次后转结构化错误", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const res = await GET(req("/api/wan/banner/json"));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await res.json()).toMatchObject({ wanError: { kind: "network" } });
  });
});

describe("用户态请求（会话）", () => {
  it("转发 wan_auth，上游下发新 cookie → 合并回写 HttpOnly", async () => {
    fetchMock.mockResolvedValue(upstreamJson(ok, { setCookies: ["token=abc; Path=/; HttpOnly"] }));
    const res = await GET(req("/api/wan/user/lg/userinfo/json", { cookie: "token=old" }));

    expect(upstreamHeaders().cookie).toBe("token=old");
    expect(upstreamInit().cache).toBe("no-store");
    const setCookies = res.headers.getSetCookie();
    expect(setCookies).toHaveLength(1);
    expect(setCookies[0]).toContain("wan_auth=token%3Dabc");
    expect(setCookies[0]).toContain("HttpOnly");
    expect(setCookies[0]).toContain("SameSite=lax");
  });

  it("上游没有 set-cookie → 不回写、不续期", async () => {
    fetchMock.mockResolvedValue(upstreamJson(ok));
    const res = await GET(req("/api/wan/user/lg/userinfo/json", { cookie: "token=abc" }));
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("登出：上游把 cookie 置空 → 删除 wan_auth", async () => {
    fetchMock.mockResolvedValue(
      upstreamJson(ok, { setCookies: ["token=; Max-Age=0", "token.sig=; Max-Age=0"] }),
    );
    const res = await GET(req("/api/wan/user/logout/json", { cookie: "token=abc; token.sig=x" }));
    const setCookies = res.headers.getSetCookie();
    expect(setCookies).toHaveLength(1);
    expect(setCookies[0]).toMatch(/^wan_auth=/);
    expect(setCookies[0]).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
  });

  it("登录 POST：表单原样透传 + 业务码原样返回", async () => {
    fetchMock.mockResolvedValue(
      upstreamJson(
        { errorCode: 0, errorMsg: "", data: { id: 1, username: "u" } },
        { setCookies: ["token=xyz; Path=/"] },
      ),
    );
    const res = await POST(
      req("/api/wan/user/login", {
        method: "POST",
        body: "username=u&password=p",
        contentType: "application/x-www-form-urlencoded",
      }),
    );
    expect(upstreamInit().method).toBe("POST");
    expect(upstreamInit().body).toBe("username=u&password=p");
    expect(upstreamHeaders()["content-type"]).toBe("application/x-www-form-urlencoded");
    expect(upstreamHeaders().cookie).toBeUndefined();
    expect(await res.json()).toMatchObject({ data: { username: "u" } });
    expect(res.headers.getSetCookie()[0]).toContain("wan_auth=token%3Dxyz");
  });

  it("登录失败（业务码非 0）原样透传，不写 cookie", async () => {
    fetchMock.mockResolvedValue(
      upstreamJson({ errorCode: -1, errorMsg: "账号密码不匹配", data: null }),
    );
    const res = await POST(
      req("/api/wan/user/login", {
        method: "POST",
        body: "username=u&password=p",
        contentType: "application/x-www-form-urlencoded",
      }),
    );
    expect(await res.json()).toMatchObject({ errorCode: -1, errorMsg: "账号密码不匹配" });
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("POST 网络错误不重试（防重复提交）", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const res = await POST(
      req("/api/wan/user/login", {
        method: "POST",
        body: "username=u",
        contentType: "application/x-www-form-urlencoded",
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await res.json()).toMatchObject({ wanError: { kind: "network" } });
  });

  it("请求体超过上限 → 413 结构化错误，不回源", async () => {
    const res = await POST(
      req("/api/wan/user/login", {
        method: "POST",
        body: "x".repeat(200),
        contentType: "application/x-www-form-urlencoded",
      }),
    );
    expect(await res.json()).toMatchObject({ wanError: { kind: "client", code: 413 } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("限流（单实例）", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("同一 IP 超出窗口配额 → 429 + retry-after；无 IP 头时放行", async () => {
    vi.resetModules();
    vi.stubEnv("RATE_LIMIT_MAX_REQUESTS", "2");
    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "60000");
    const { GET: limitedGet } = await import("./route");
    fetchMock.mockResolvedValue(upstreamJson(ok));

    const withIp = { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } };
    expect((await limitedGet(req("/api/wan/banner/json", withIp))).status).toBe(200);
    expect((await limitedGet(req("/api/wan/banner/json", withIp))).status).toBe(200);
    const blocked = await limitedGet(req("/api/wan/banner/json", withIp));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).not.toBeNull();
    expect(await blocked.json()).toMatchObject({ wanError: { code: 429 } });

    // 另一个 IP 不受影响
    expect(
      (
        await limitedGet(
          req("/api/wan/banner/json", { headers: { "x-forwarded-for": "198.51.100.9" } }),
        )
      ).status,
    ).toBe(200);
    // 拿不到 IP → fail-open
    expect((await limitedGet(req("/api/wan/banner/json"))).status).toBe(200);
  });
});
