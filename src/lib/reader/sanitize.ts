/*
 * 阅读模式净化器：把站点 HTML 提炼为白名单节点树（纯数据，渲染时逐节点
 * createElement，绝不 innerHTML——天然免疫 XSS）。
 * - 内容根启发式：<article> → 微信 #js_content → #content → .article-content → body
 * - 正文过短（<200 字符，典型 CSR 空壳）返回 null，调用方回退 iframe
 * - URL 全部绝对化；script/style 等整体剔除，白名单外标签整棵丢弃
 *
 * 环境无关：入参是「已解析的文档」而非 HTML 字符串，因此同一份逻辑既能在
 * 服务端跑（/api/reader 用 linkedom 解析后传入），也能在测试里用 happy-dom 跑。
 */

export interface ReaderNode {
  tag: string;
  text?: string;
  attrs?: Record<string, string>;
  children?: ReaderNode[];
}

/** 结构化 DOM 接口：lib.dom 的 Document/Element 与 linkedom 的实现都满足 */
export interface HtmlNode {
  nodeType: number;
  textContent: string | null;
  childNodes: ArrayLike<HtmlNode>;
}

export interface HtmlElement extends HtmlNode {
  tagName: string;
  getAttribute(name: string): string | null;
  remove(): void;
}

export interface HtmlDocument {
  querySelector(selectors: string): HtmlElement | null;
  querySelectorAll(selectors: string): ArrayLike<HtmlElement>;
  getElementById(id: string): HtmlElement | null;
  body: HtmlElement | null;
}

/** DOM 节点类型常量（不依赖全局 Node，linkedom 下也可用） */
const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

/** 允许进入节点树的标签（渲染端也会再校验一遍，见 views/web-detail-view.tsx） */
export const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "sup",
  "sub",
  "code",
  "pre",
  "blockquote",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "figure",
  "figcaption",
  "span",
  "div",
  "section",
  "article",
]);

const DROP_SELECTOR =
  "script,style,noscript,template,iframe,svg,link,meta,form,input,button,select,textarea,audio,video,object,embed";

const MAX_NODES = 4000;
const MAX_DEPTH = 25;
const MIN_CONTENT_CHARS = 200;

function absolutize(url: string, base: string): string | null {
  try {
    const resolved = new URL(url, base);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

/** 已解析文档 → 白名单节点树；无法提炼出足够正文时返回 null */
export function extractReaderNodes(doc: HtmlDocument, baseUrl: string): ReaderNode[] | null {
  Array.from(doc.querySelectorAll(DROP_SELECTOR)).forEach((el) => el.remove());

  const root =
    doc.querySelector("article") ??
    doc.getElementById("js_content") ??
    doc.querySelector("#content") ??
    doc.querySelector(".article-content") ??
    doc.body;
  if (!root || (root.textContent ?? "").trim().length < MIN_CONTENT_CHARS) {
    return null;
  }

  const counter = { n: 0 };
  const nodes: ReaderNode[] = [];
  for (const child of Array.from(root.childNodes)) {
    const converted = convertNode(child, baseUrl, 0, counter);
    if (converted === null) {
      continue;
    }
    if (Array.isArray(converted)) {
      nodes.push(...converted);
    } else {
      nodes.push(converted);
    }
    if (counter.n > MAX_NODES) {
      break;
    }
  }
  return nodes.length > 0 ? nodes : null;
}

function convertNode(
  node: HtmlNode,
  base: string,
  depth: number,
  counter: { n: number },
): ReaderNode | ReaderNode[] | null {
  if (depth > MAX_DEPTH || counter.n > MAX_NODES) {
    return null;
  }
  if (node.nodeType === TEXT_NODE) {
    const text = node.textContent ?? "";
    if (text.trim() === "") {
      return null;
    }
    counter.n += 1;
    return { tag: "#text", text };
  }
  if (node.nodeType !== ELEMENT_NODE) {
    return null;
  }

  const el = node as HtmlElement;
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_TAGS.has(tag)) {
    return null;
  }
  counter.n += 1;

  if (tag === "br" || tag === "hr") {
    return { tag };
  }
  if (tag === "img") {
    const raw = el.getAttribute("src") ?? el.getAttribute("data-src") ?? "";
    const src = absolutize(raw, base);
    if (src === null) {
      return null;
    }
    return { tag, attrs: { src, alt: el.getAttribute("alt") ?? "" } };
  }
  if (tag === "a") {
    const href = absolutize(el.getAttribute("href") ?? "", base);
    const out: ReaderNode = { tag };
    if (href !== null) {
      out.attrs = { href };
    }
    out.children = convertChildren(el, base, depth, counter);
    return out;
  }

  const out: ReaderNode = { tag };
  out.children = convertChildren(el, base, depth, counter);
  return out;
}

function convertChildren(
  el: HtmlElement,
  base: string,
  depth: number,
  counter: { n: number },
): ReaderNode[] {
  const children: ReaderNode[] = [];
  for (const child of Array.from(el.childNodes)) {
    const converted = convertNode(child, base, depth + 1, counter);
    if (converted === null) {
      continue;
    }
    if (Array.isArray(converted)) {
      children.push(...converted);
    } else {
      children.push(converted);
    }
    if (counter.n > MAX_NODES) {
      break;
    }
  }
  return children;
}
