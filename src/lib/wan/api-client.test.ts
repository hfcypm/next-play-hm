import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiWan, apiWanData, apiWanForm } from "./api-client";
import { WanError } from "./error";

/*
 * 浏览器侧访问助手回归：代理错误还原、超时、调用方取消（signal 透传）。
 */

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function lastInit(): RequestInit {
  const init = fetchMock.mock.calls.at(-1)?.[1];
  if (init === undefined) {
    throw new Error("fetch was not called");
  }
  return init;
}

const ok = { errorCode: 0, errorMsg: "", data: { id: 1 } };

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiWan", () => {
  it("统一走 /api/wan 代理：同源凭证、no-store、带超时信号", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ok));
    await expect(apiWan("/banner/json")).resolves.toEqual(ok);

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/wan/banner/json");
    const init = lastInit();
    expect(init.credentials).toBe("same-origin");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("代理返回结构化 wanError → 还原为 WanError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ wanError: { kind: "timeout", code: -1, message: "上游超时" } }),
    );
    const error = await apiWan("/banner/json").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WanError);
    expect(error).toMatchObject({ kind: "timeout", code: -1, message: "上游超时" });
  });

  it("代理响应不是 JSON → WanError(network)", async () => {
    fetchMock.mockResolvedValue(new Response("<html>502</html>", { status: 502 }));
    await expect(apiWan("/banner/json")).rejects.toMatchObject({
      kind: "network",
      message: "代理响应不是合法 JSON",
    });
  });

  it("超时（TimeoutError）→ WanError(timeout)", async () => {
    fetchMock.mockRejectedValue(new DOMException("TimeoutError", "TimeoutError"));
    await expect(apiWan("/banner/json")).rejects.toMatchObject({ kind: "timeout" });
  });

  it("网络失败 → WanError(network)", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(apiWan("/banner/json")).rejects.toMatchObject({ kind: "network" });
  });

  it("调用方 signal 透传：中止后抛 AbortError（TanStack 识别为取消，不进错误态）", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    const promise = apiWan("/banner/json", { signal: controller.signal });
    const passed = lastInit().signal;
    // 传给 fetch 的是「调用方信号 + 超时」的组合信号，而不是原信号
    expect(passed).not.toBe(controller.signal);
    expect(passed?.aborted).toBe(false);

    controller.abort();
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DOMException);
    expect(error).toMatchObject({ name: "AbortError" });
    expect(error).not.toBeInstanceOf(WanError);
  });

  it("apiWanForm：表单编码 + content-type", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ok));
    await apiWanForm("/user/login", { username: "u", password: "p@1" });
    const init = lastInit();
    expect(init.method).toBe("POST");
    expect(init.body).toBe("username=u&password=p%401");
    expect((init.headers as Record<string, string>)["content-type"]).toBe(
      "application/x-www-form-urlencoded",
    );
  });
});

describe("apiWanData", () => {
  const schema = z.object({ id: z.number() });

  it("成功：返回校验后的 data", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ok));
    await expect(apiWanData(schema, "/x")).resolves.toEqual({ id: 1 });
  });

  it("业务码非 0 → WanError(business)", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ errorCode: -1, errorMsg: "失败", data: null }));
    await expect(apiWanData(schema, "/x")).rejects.toMatchObject({
      kind: "business",
      code: -1,
      message: "失败",
    });
  });

  it("结构不符 → WanError(parse)", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ errorCode: 0, errorMsg: "", data: { id: "x" } }));
    await expect(apiWanData(schema, "/x")).rejects.toMatchObject({ kind: "parse" });
  });
});
