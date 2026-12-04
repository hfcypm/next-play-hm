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
