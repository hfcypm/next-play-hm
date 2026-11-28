import { describe, expect, it } from "vitest";
import { mergeCookies } from "./cookies";

/*
 * Cookie 合并器回归：逐条对应鸿蒙 CookieInterceptor.mergeCookies 的语义。
 */

describe("mergeCookies", () => {
  it("空 jar + 普通 set-cookie → 建立会话", () => {
    expect(mergeCookies(undefined, ["JSESSIONID=abc; Path=/; HttpOnly"])).toBe("JSESSIONID=abc");
  });

  it("已有 jar + 新值 → 覆盖同名（Map 覆盖保留原插入位置，与鸿蒙实现一致）", () => {
    expect(
      mergeCookies("JSESSIONID=old; token_pass=p1", ["JSESSIONID=new; Path=/; Secure; HttpOnly"]),
    ).toBe("JSESSIONID=new; token_pass=p1");
  });

  it('空值 "" → 删除该 cookie（logout 置空语义）', () => {
    expect(
      mergeCookies("JSESSIONID=abc; loginUserName=wendell", [
        'loginUserName=""; Expires=Thu, 01-Jan-1970 00:00:10 GMT; Path=/',
      ]),
    ).toBe("JSESSIONID=abc");
  });

  it("单引号包裹空值也视为删除", () => {
    expect(mergeCookies("a=1; b=2", ['a=""; Path=/'])).toBe("b=2");
  });

  it("全部删除 → 返回 null（调用方应移除 cookie）", () => {
    expect(mergeCookies("a=1", ['a=""; Path=/'])).toBeNull();
  });

  it("一次合并多条 set-cookie（string 与 array 两种形态上游都可能出现）", () => {
    const result = mergeCookies("keep=1; drop=2", ["drop=; Path=/", "fresh=x; Path=/"]);
    expect(result).toBe("keep=1; fresh=x");
  });

  it("值中含等号：首个 = 之前为名，其余保留在值里", () => {
    expect(mergeCookies(undefined, ["token=a=b=c; Path=/"])).toBe("token=a=b=c");
  });

  it("畸形段（无 = 或空名）跳过不抛错", () => {
    expect(mergeCookies("a=1", ["malformed", "=nokey", "b=2"])).toBe("a=1; b=2");
  });

  it("空白 jar 串与 undefined 等价", () => {
    expect(mergeCookies("", ["k=v"])).toBe("k=v");
  });
});
