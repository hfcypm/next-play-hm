// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { extractReaderNodes } from "./sanitize";

/*
 * 阅读模式净化器回归：白名单剔除、URL 绝对化、正文过短判定。
 */

const wrap = (body: string) =>
  `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`;

// MIN_CONTENT_CHARS = 200：所有「应成功提取」的用例都要跨过正文长度门槛
const longText = "正".repeat(220);

describe("extractReaderNodes", () => {
  it("剔除 script/style 并保留正文文本", () => {
    const nodes = extractReaderNodes(
      wrap(
        `<article><p>${longText}</p><script>alert(1)</script><style>p{}</style><p>你好世界</p></article>`,
      ),
      "https://example.com/a",
    );
    expect(nodes).not.toBeNull();
    const text = JSON.stringify(nodes);
    expect(text).toContain("你好世界");
    expect(text).not.toContain("alert");
  });

  it("相对地址图片与链接绝对化", () => {
    const nodes = extractReaderNodes(
      wrap(`<article><p>${longText}</p><img src="/img/x.png"><a href="/post/1">链接</a></article>`),
      "https://example.com/a/b",
    );
    expect(nodes).not.toBeNull();
    const text = JSON.stringify(nodes);
    expect(text).toContain("https://example.com/img/x.png");
    expect(text).toContain("https://example.com/post/1");
  });

  it("script 内的相对地址不会泄漏（整体剔除）", () => {
    const nodes = extractReaderNodes(
      wrap(`<article><p>${longText}</p><script>var a="/secret";</script></article>`),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    expect(JSON.stringify(nodes)).not.toContain("/secret");
  });

  it("正文过短（CSR 空壳）→ null 触发 iframe 回退", () => {
    expect(
      extractReaderNodes(wrap("<article><p>加载中</p></article>"), "https://x.com/"),
    ).toBeNull();
  });

  it("优先取 <article> 而非整页（导航栏不入正文）", () => {
    const nodes = extractReaderNodes(
      wrap('<nav><a href="/">首页</a></nav><article><p>' + "正".repeat(250) + "</p></article>"),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    expect(JSON.stringify(nodes)).not.toContain("首页");
  });

  it("非法图片协议（javascript:）被丢弃", () => {
    const nodes = extractReaderNodes(
      wrap(`<article><p>${longText}</p><img src="javascript:alert(1)"></article>`),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    expect(JSON.stringify(nodes)).not.toContain("javascript:");
  });
});
