import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { wanFetch, wanRequest, wanRequestRaw } from "./client";
import { WanError } from "./error";

/*
 * 上游请求内核回归：重试策略、总预算、取消、缓存选项、业务码与 schema 校验。
 * fetch 全程被 mock，不产生真实网络请求。
 */

const fetchMock = vi.fn<typeof fetch>();

function json(
  body: unknown,
  init: { status?: number; setCookies?: string[]; contentType?: string } = {},
): Response {
  const headers = new Headers({ "content-type": init.contentType ?? "application/json" });
  for (const cookie of init.setCookies ?? []) {
    headers.append("set-cookie", cookie);
  }
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

function lastInit(): RequestInit & { next?: { revalidate?: number; tags?: string[] } } {
  const init = fetchMock.mock.calls.at(-1)?.[1];
  if (init === undefined) {
    throw new Error("fetch was not called");
  }
  return init as RequestInit & { next?: { revalidate?: number; tags?: string[] } };
}

const envelope = (data: unknown, errorCode = 0, errorMsg = "") => ({ errorCode, errorMsg, data });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("wanFetch", () => {
  it("GET 成功：返回原始响应，不解析业务码", async () => {
    fetchMock.mockResolvedValue(json(envelope(null, -1, "业务错误")));
    const result = await wanFetch("/banner/json");
    expect(result).toMatchObject({ status: 200, ok: true, attempts: 1 });
    expect(JSON.parse(result.text)).toMatchObject({ errorCode: -1 });
    expect(result.setCookies).toEqual([]);
  });

  it("公共 GET 进数据缓存：revalidate + 总 tag + 按路径 tag", async () => {
    fetchMock.mockResolvedValue(json(envelope([])));
    await wanFetch("/banner/json", { cache: "public", tag: "wan-public:/banner/json" });
    expect(lastInit().next).toEqual({
      revalidate: 120,
      tags: ["wan-public", "wan-public:/banner/json"],
    });
    expect(lastInit().cache).toBeUndefined();
  });

  it("带 cookie 的请求恒 no-store 且转发 cookie", async () => {
    fetchMock.mockResolvedValue(json(envelope(null)));
    await wanFetch("/user/lg/userinfo/json", { cookie: "a=1; b=2" });
    expect(lastInit().cache).toBe("no-store");
    expect((lastInit().headers as Record<string, string>).cookie).toBe("a=1; b=2");
  });

  it("POST 表单：编码为 x-www-form-urlencoded 且恒 no-store", async () => {
    fetchMock.mockResolvedValue(json(envelope(null)));
    await wanFetch("/user/login", { method: "POST", form: { username: "u", password: "p@1" } });
    const init = lastInit();
    expect(init.method).toBe("POST");
    expect(init.body).toBe("username=u&password=p%401");
    expect((init.headers as Record<string, string>)["content-type"]).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(init.cache).toBe("no-store");
  });

  it("代理透传 rawBody：请求体与 content-type 原样转发", async () => {
    fetchMock.mockResolvedValue(json(envelope(null)));
    await wanFetch("/user/login", {
      method: "POST",
      rawBody: "username=u&password=p",
      contentType: "application/x-www-form-urlencoded",
    });
    expect(lastInit().body).toBe("username=u&password=p");
  });

  it("幂等 GET 的网络错误最多重试 2 次（共 3 次尝试）", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(wanFetch("/banner/json")).rejects.toMatchObject({ kind: "network" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("重试后成功：attempts 计数正确", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(json(envelope([])));
    const result = await wanFetch("/banner/json");
    expect(result.attempts).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("POST 不重试（防重复提交）", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(wanFetch("/user/login", { method: "POST", form: {} })).rejects.toMatchObject({
      kind: "network",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("非 2xx 不重试：原样返回状态", async () => {
    fetchMock.mockResolvedValue(json({ message: "boom" }, { status: 500 }));
    const result = await wanFetch("/banner/json");
    expect(result).toMatchObject({ status: 500, ok: false, attempts: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("上游响应体超限 → WanError(server)，不重试", async () => {
    fetchMock.mockResolvedValue(
      new Response("x".repeat(5_100_000), {
        headers: { "content-type": "application/json" },
      }),
    );
    await expect(wanFetch("/banner/json")).rejects.toMatchObject({ kind: "server" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("调用方取消 → 立即抛出且不重试", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const promise = wanFetch("/banner/json", { signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toBeInstanceOf(WanError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("总预算耗尽即放弃（不会 15s × 3 拖过函数时限）", async () => {
    vi.resetModules();
    vi.stubEnv("WAN_TOTAL_TIMEOUT_MS", "40");
    vi.stubEnv("WAN_READ_TIMEOUT_MS", "1000");
    const { wanFetch: fetchWithBudget } = await import("./client");
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("TimeoutError", "TimeoutError"));
          });
        }),
    );
    const started = Date.now();
    await expect(fetchWithBudget("/banner/json")).rejects.toMatchObject({ kind: "timeout" });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("指数退避：第 n 次重试等待 base × 2^(n-1)", async () => {
    vi.resetModules();
    vi.stubEnv("WAN_RETRY_BASE_DELAY_MS", "60");
    vi.stubEnv("WAN_RETRY_JITTER_MS", "0");
    const { wanFetch: fetchWithBackoff } = await import("./client");
    fetchMock
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(json(envelope([])));
    const started = Date.now();
    await fetchWithBackoff("/banner/json");
    // 60 + 120 = 180ms
    expect(Date.now() - started).toBeGreaterThanOrEqual(150);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("wanRequest", () => {
  const schema = z.object({ id: z.number() });

  it("成功：zod 校验后返回外壳 + set-cookie", async () => {
    fetchMock.mockResolvedValue(
      json(envelope({ id: 1 }), { setCookies: ["k=v; Path=/", "k2=v2"] }),
    );
    const call = await wanRequest(schema, "/x");
    expect(call.result).toEqual({ errorCode: 0, errorMsg: "", data: { id: 1 } });
    expect(call.setCookies).toEqual(["k=v; Path=/", "k2=v2"]);
  });

  it("业务码非 0 → WanError(business)，携带 code 与 message", async () => {
    fetchMock.mockResolvedValue(json(envelope(null, -1001, "请先登录")));
    await expect(wanRequest(schema, "/x")).rejects.toMatchObject({
      kind: "business",
      code: -1001,
      message: "请先登录",
    });
  });

  it("acceptBusinessCodes：外壳原样返回，不校验 data", async () => {
    fetchMock.mockResolvedValue(json(envelope({ anything: true }, -1001, "未登录")));
    const call = await wanRequest(schema, "/x", { acceptBusinessCodes: [-1001] });
    expect(call.result.errorCode).toBe(-1001);
    expect(call.result.data).toEqual({ anything: true });
  });

  it("schema 不符 → WanError(parse)", async () => {
    fetchMock.mockResolvedValue(json(envelope({ id: "not-a-number" })));
    await expect(wanRequest(schema, "/x")).rejects.toMatchObject({ kind: "parse" });
  });

  it("非 JSON 响应 → WanError(parse)", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>blocked</html>", { headers: { "content-type": "text/html" } }),
    );
    await expect(wanRequest(schema, "/x")).rejects.toMatchObject({ kind: "parse" });
  });

  it("JSON 但不是 wanandroid 外壳 → WanError(parse)", async () => {
    fetchMock.mockResolvedValue(json([1, 2, 3]));
    await expect(wanRequest(schema, "/x")).rejects.toMatchObject({ kind: "parse" });
  });

  it("非 2xx → WanError(server/client)", async () => {
    fetchMock.mockResolvedValue(json({}, { status: 502 }));
    await expect(wanRequest(schema, "/x")).rejects.toMatchObject({ kind: "server", code: 502 });
    fetchMock.mockResolvedValue(json({}, { status: 404 }));
    await expect(wanRequest(schema, "/x")).rejects.toMatchObject({ kind: "client", code: 404 });
  });

  it("wanRequestRaw：只判业务码", async () => {
    fetchMock.mockResolvedValue(json(envelope(null)));
    await expect(wanRequestRaw("/user/logout/json")).resolves.toMatchObject({
      result: { errorCode: 0 },
    });
  });
});
