import type { Article } from "./models";

/*
 * 打开文章详情（对应鸿蒙 WebDetail 跳转）：url + title 走查询参数。
 * 各列表页共用，避免到处手拼 URLSearchParams。
 */
export function webDetailHref(article: Pick<Article, "link" | "title">): string {
  const params = new URLSearchParams({ url: article.link, title: article.title });
  return `/article/web?${params.toString()}`;
}

/** 链接的主机名（展示用；非法 URL 回落空串） */
export function linkHostname(link: string): string {
  try {
    return new URL(link).hostname;
  } catch {
    return "";
  }
}

/**
 * 规范化用户输入的 http(s) 链接（新增分享时用）：去掉首尾空白并经 URL 解析器规范化；
 * 其余（空串、javascript:、相对路径、坏 URL）一律返回 null，交给调用方提示。
 */
export function normalizeHttpLink(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
