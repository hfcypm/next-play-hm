import { describe, expect, it } from "vitest";
import { WAN_ERROR_KIND, WanError } from "./error";

describe("WanError", () => {
  it("toString：业务错误直接展示 errorMsg，其余展示 kind(code)", () => {
    expect(WanError.business(-1, "账号密码不匹配").toString()).toBe("账号密码不匹配");
    expect(new WanError(WAN_ERROR_KIND.TIMEOUT, -1, "请求超时").toString()).toBe(
      "timeout(-1): 请求超时",
    );
  });

  it("isRetryable：仅 NETWORK / TIMEOUT", () => {
    expect(new WanError(WAN_ERROR_KIND.NETWORK, -1, "").isRetryable).toBe(true);
    expect(new WanError(WAN_ERROR_KIND.TIMEOUT, -1, "").isRetryable).toBe(true);
    expect(new WanError(WAN_ERROR_KIND.SERVER, 500, "").isRetryable).toBe(false);
    expect(WanError.business(-1, "").isRetryable).toBe(false);
  });

  it("from：TimeoutError → timeout，其余 Error → network，WanError 原样", () => {
    expect(WanError.from(new DOMException("TimeoutError", "TimeoutError")).kind).toBe("timeout");
    expect(WanError.from(new TypeError("fetch failed")).kind).toBe("network");
    expect(WanError.from("boom").kind).toBe("network");
    const original = WanError.parse("x");
    expect(WanError.from(original)).toBe(original);
  });

  it("fromStatus：5xx → server，4xx → client", () => {
    expect(WanError.fromStatus(503)).toMatchObject({ kind: "server", code: 503 });
    expect(WanError.fromStatus(404)).toMatchObject({ kind: "client", code: 404 });
  });
});

describe("WanError.fromProxyBody", () => {
  it("每种 kind 都原样还原（回归：上一版查表方式错误，全部降级成 network）", () => {
    for (const kind of Object.values(WAN_ERROR_KIND)) {
      const error = WanError.fromProxyBody({ wanError: { kind, code: 7, message: "m" } });
      expect(error.kind, kind).toBe(kind);
      expect(error).toMatchObject({ code: 7, message: "m" });
    }
  });

  it("未知 kind / 缺字段 → 回落 network 与默认值", () => {
    expect(WanError.fromProxyBody({ wanError: { kind: "weird" } })).toMatchObject({
      kind: "network",
      code: -1,
      message: "未知错误",
    });
    expect(WanError.fromProxyBody({ wanError: {} })).toMatchObject({ kind: "network" });
  });

  it("不是 wanError 结构 → 代理响应异常", () => {
    expect(WanError.fromProxyBody({ errorCode: 0 })).toMatchObject({
      kind: "network",
      message: "代理响应异常",
    });
    expect(WanError.fromProxyBody(null)).toMatchObject({ message: "代理响应异常" });
  });
});
