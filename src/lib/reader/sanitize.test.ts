// @vitest-environment happy-dom
import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";
import { extractReaderNodes, type HtmlDocument } from "./sanitize";

/*
 * 阅读模式净化器回归：白名单剔除、URL 绝对化、正文过短判定。
 * 同一套断言跑两种解析器：happy-dom（浏览器语义）与 linkedom（服务端 /api/reader 实际使用）。
 */

const wrap = (body: string) =>
  `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`;

// MIN_CONTENT_CHARS = 200：所有「应成功提取」的用例都要跨过正文长度门槛
const longText = "正".repeat(220);

const extractWithDom = (html: string, base: string) =>
  extractReaderNodes(new DOMParser().parseFromString(html, "text/html"), base);

const extractWithLinkedom = (html: string, base: string) => {
  const { document } = parseHTML(html);
  return extractReaderNodes(document as unknown as HtmlDocument, base);
};

describe("extractReaderNodes（happy-dom）", () => {
  it("剔除 script/style 并保留正文文本", () => {
    const nodes = extractWithDom(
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
    const nodes = extractWithDom(
      wrap(`<article><p>${longText}</p><img src="/img/x.png"><a href="/post/1">链接</a></article>`),
      "https://example.com/a/b",
    );
    expect(nodes).not.toBeNull();
    const text = JSON.stringify(nodes);
    expect(text).toContain("https://example.com/img/x.png");
    expect(text).toContain("https://example.com/post/1");
  });

  it("script 内的相对地址不会泄漏（整体剔除）", () => {
    const nodes = extractWithDom(
      wrap(`<article><p>${longText}</p><script>var a="/secret";</script></article>`),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    expect(JSON.stringify(nodes)).not.toContain("/secret");
  });

  it("正文过短（CSR 空壳）→ null 触发 iframe 回退", () => {
    expect(extractWithDom(wrap("<article><p>加载中</p></article>"), "https://x.com/")).toBeNull();
  });

  it("优先取 <article> 而非整页（导航栏不入正文）", () => {
    const nodes = extractWithDom(
      wrap('<nav><a href="/">首页</a></nav><article><p>' + "正".repeat(250) + "</p></article>"),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    expect(JSON.stringify(nodes)).not.toContain("首页");
  });

  it("非法图片协议（javascript:）被丢弃", () => {
    const nodes = extractWithDom(
      wrap(`<article><p>${longText}</p><img src="javascript:alert(1)"></article>`),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    expect(JSON.stringify(nodes)).not.toContain("javascript:");
  });
});

describe("extractReaderNodes（linkedom：服务端解析器）", () => {
  it("剔除 script/style 并保留正文文本", () => {
    const nodes = extractWithLinkedom(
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

  it("相对地址绝对化（含微信 data-src 懒加载图）", () => {
    const nodes = extractWithLinkedom(
      wrap(
        `<div id="js_content"><p>${longText}</p><img data-src="/img/wx.png" alt="图"><a href="post/2">链接</a></div>`,
      ),
      "https://mp.weixin.qq.com/s/abc",
    );
    expect(nodes).not.toBeNull();
    const text = JSON.stringify(nodes);
    expect(text).toContain("https://mp.weixin.qq.com/img/wx.png");
    expect(text).toContain("https://mp.weixin.qq.com/s/post/2");
  });

  it("正文过短 → null", () => {
    expect(
      extractWithLinkedom(wrap("<article><p>加载中</p></article>"), "https://x.com/"),
    ).toBeNull();
  });

  it("白名单外标签整棵丢弃（表单 / 按钮 / 内嵌 iframe 不入正文）", () => {
    const nodes = extractWithLinkedom(
      wrap(
        `<article><p>${longText}</p><form><input value="secret"><button>提交</button></form><iframe src="https://evil.example/"></iframe></article>`,
      ),
      "https://example.com/",
    );
    expect(nodes).not.toBeNull();
    const text = JSON.stringify(nodes);
    expect(text).not.toContain("secret");
    expect(text).not.toContain("evil.example");
  });
});
