import { describe, expect, it } from "vitest";
import { resolveSessionUpdate } from "./session";

/*
 * 会话写回策略回归：只在 jar 真的变化时才动 wan_auth。
 * 这是修复「并发公共 GET 用旧 jar 覆盖刚登录 cookie」的核心断言。
 */

describe("resolveSessionUpdate", () => {
  it("上游没有 set-cookie → 不触碰会话（不回写、不续期、不发删除头）", () => {
    expect(resolveSessionUpdate("a=1; b=2", [])).toEqual({ action: "none" });
    expect(resolveSessionUpdate(undefined, [])).toEqual({ action: "none" });
  });

  it("上游下发新 cookie → set 合并结果", () => {
    expect(resolveSessionUpdate("a=1", ["b=2; Path=/; HttpOnly"])).toEqual({
      action: "set",
      value: "a=1; b=2",
    });
  });

  it("合并结果与当前 jar 相同 → none", () => {
    expect(resolveSessionUpdate("a=1; b=2", ["a=1; Path=/"])).toEqual({ action: "none" });
  });

  it("上游把唯一 cookie 置空 → delete（登出 / 会话过期）", () => {
    expect(resolveSessionUpdate("a=1", ["a=; Max-Age=0"])).toEqual({ action: "delete" });
  });

  it("只清掉 jar 里的一部分 → set 剩余 cookie（不为空就不删）", () => {
    expect(resolveSessionUpdate("a=1; b=2", ["a=; Max-Age=0"])).toEqual({
      action: "set",
      value: "b=2",
    });
  });

  it("匿名且上游只下发了空值 cookie → none（不给匿名用户发删除头）", () => {
    expect(resolveSessionUpdate(undefined, ["a=; Max-Age=0"])).toEqual({ action: "none" });
  });

  it("已有 jar 被全部置空 → delete", () => {
    expect(resolveSessionUpdate("a=1", ["a=; Max-Age=0", 'b=""'])).toEqual({ action: "delete" });
  });
});
