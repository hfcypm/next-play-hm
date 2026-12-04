import { describe, expect, it } from "vitest";
import { linkHostname, normalizeHttpLink, webDetailHref } from "./open-article";

/*
 * 文章详情跳转回归：url / title 走查询参数（中文标题必须正确编码），
 * 主机名用于「足迹」等处展示来源，非法链接不能抛错。
 */

describe("webDetailHref", () => {
  it("拼接 /article/web?url=…&title=…，并正确编码", () => {
    expect(webDetailHref({ link: "https://a.com/x?y=1", title: "标题 & 空格" })).toBe(
      "/article/web?url=https%3A%2F%2Fa.com%2Fx%3Fy%3D1&title=%E6%A0%87%E9%A2%98+%26+%E7%A9%BA%E6%A0%BC",
    );
  });

  it("只需要 link 与 title 两个字段", () => {
    expect(webDetailHref({ link: "https://a", title: "" })).toBe(
      "/article/web?url=https%3A%2F%2Fa&title=",
    );
  });
});

describe("linkHostname", () => {
  it("取主机名；非法 URL 回落空串", () => {
    expect(linkHostname("https://mp.weixin.qq.com/s/abc")).toBe("mp.weixin.qq.com");
    expect(linkHostname("http://a.b:8080/x")).toBe("a.b");
    expect(linkHostname("not a url")).toBe("");
    expect(linkHostname("")).toBe("");
  });
});

describe("normalizeHttpLink", () => {
  it("http(s) 链接：去首尾空白并经 URL 解析器规范化", () => {
    expect(normalizeHttpLink("  https://juejin.cn/post/1  ")).toBe("https://juejin.cn/post/1");
    expect(normalizeHttpLink("http://a.com")).toBe("http://a.com/");
    expect(normalizeHttpLink("https://a.com/x?y=1#z")).toBe("https://a.com/x?y=1#z");
  });

  it("空串 / 相对路径 / 非 http(s) / 坏 URL → null", () => {
    for (const value of [
      "",
      "   ",
      "/relative",
      "not a url",
      "javascript:alert(1)",
      "ftp://a.com",
    ]) {
      expect(normalizeHttpLink(value), value).toBeNull();
    }
  });
});
