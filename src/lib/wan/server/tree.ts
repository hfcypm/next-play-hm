import { unstable_cache } from "next/cache";
import { z } from "zod";
import { WAN_PUBLIC_TAG, wanRequest } from "../client";
import { wanEndpoints } from "../endpoints";
import { toArticle } from "../mappers/article";
import { toTreeChapters } from "../mappers/tree";
import type { Article, TreeArticlePage, TreeChapter } from "../models";
import { articlePageDtoSchema, treeDtoSchema } from "../types";

/*
 * 体系服务端取数（对应鸿蒙 TreeRepository）：本项目唯一仍在 RSC 里直连上游的域。
 * - /tree/json 一级分类 + 内嵌二级一次全量；二级目录下文章分页 page 从 0 起
 * - 走 unstable_cache（跨部署持久）：体系树 5 分钟、文章首屏 2 分钟，同一份内容
 *   全用户共享；RSC 不再每次导航都跨境回源两次（页面段 force-dynamic 会把 fetch 级
 *   revalidate 覆盖成 no-store，故不用 fetch 缓存）
 * - 失败不写缓存（unstable_cache 只存成功结果），上游恢复后下一次请求即自愈
 */

/** 全部体系分类树（无缓存） */
export async function fetchTrees(): Promise<TreeChapter[]> {
  const { result } = await wanRequest(z.array(treeDtoSchema), wanEndpoints.tree());
  return toTreeChapters(result.data);
}

/** 二级目录下文章分页：cid + 页码（从 0 起，无缓存） */
export async function fetchTreeArticles(cid: number, page: number): Promise<TreeArticlePage> {
  const { result } = await wanRequest(articlePageDtoSchema, wanEndpoints.treeArticles(cid, page));
  const articles: Article[] = result.data.datas.map(toArticle);
  return { articles, over: result.data.over };
}

const TREE_REVALIDATE_SECONDS = 300;
const TREE_ARTICLES_REVALIDATE_SECONDS = 120;

/** 体系树（公共缓存，5 分钟） */
export const getTrees = unstable_cache(fetchTrees, ["wan", "tree"], {
  revalidate: TREE_REVALIDATE_SECONDS,
  tags: [WAN_PUBLIC_TAG],
});

/** 二级目录文章（公共缓存，2 分钟；cid 作为参数进入缓存键） */
export const getTreeArticles = unstable_cache(fetchTreeArticles, ["wan", "tree-articles"], {
  revalidate: TREE_ARTICLES_REVALIDATE_SECONDS,
  tags: [WAN_PUBLIC_TAG],
});
