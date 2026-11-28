import { describe, expect, it } from "vitest";
import { WanError, WAN_ERROR_KIND } from "./error";
import { friendlyWanError, wanErrorI18nKey } from "./error-message";

/*
 * 错误文案映射回归：kind → i18n key；业务错误透传服务端中文 errorMsg。
 */

const t = (key: string) => `[[${key}]]`;

describe("wanErrorI18nKey / friendlyWanError", () => {
  it("各 kind 映射到对应 i18n key", () => {
    expect(wanErrorI18nKey(new WanError(WAN_ERROR_KIND.NETWORK, -1, "x"))).toBe(
      "errors.kindNetwork",
    );
    expect(wanErrorI18nKey(new WanError(WAN_ERROR_KIND.TIMEOUT, -1, "x"))).toBe(
      "errors.kindTimeout",
    );
    expect(wanErrorI18nKey(new WanError(WAN_ERROR_KIND.SERVER, 500, "x"))).toBe(
      "errors.kindServer",
    );
    expect(wanErrorI18nKey(new WanError(WAN_ERROR_KIND.CLIENT, 404, "x"))).toBe(
      "errors.kindClient",
    );
    expect(wanErrorI18nKey(new WanError(WAN_ERROR_KIND.PARSE, -1, "x"))).toBe("errors.kindParse");
  });

  it("非 WanError → 通用网络文案 key", () => {
    expect(wanErrorI18nKey(new Error("boom"))).toBe("errors.networkGeneric");
    expect(wanErrorI18nKey("string error")).toBe("errors.networkGeneric");
  });

  it("业务错误 → null key，文案直接用服务端 errorMsg", () => {
    const business = WanError.business(-1001, "请先登录！");
    expect(wanErrorI18nKey(business)).toBeNull();
    expect(friendlyWanError(business, t)).toBe("请先登录！");
  });

  it("friendlyWanError 对传输类错误返回 t(key)", () => {
    expect(friendlyWanError(new WanError(WAN_ERROR_KIND.TIMEOUT, -1, "x"), t)).toBe(
      "[[errors.kindTimeout]]",
    );
  });
});
