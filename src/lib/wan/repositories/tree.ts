import { z } from "zod";
import { wanRequest } from "../client";
import type { Article, TreeArticlePage, TreeChapter, TreeSection } from "../models";
import { articlePageDtoSchema, treeDtoSchema } from "../types";
import { toArticle } from "./article";

/*
 * 体系仓库：复刻鸿蒙 TreeRepository。
 * /tree/json 一级分类+内嵌二级一次全量；二级目录下文章分页 page 从 0 起、
 * page_size 恒传 30（与 ProjectRepository 同策略）。
 */

export const TREE_PAGE_SIZE = 30;

/** 全部体系分类树 */
export async function getTrees(cookie?: string): Promise<TreeChapter[]> {
  const { result } = await wanRequest(z.array(treeDtoSchema), "/tree/json", {
    cookie,
  });
  return result.data.map((dto) => ({
    id: dto.id,
    name: dto.name,
    sections: dto.children.map(
      (child): TreeSection => ({ id: child.id, name: child.name })
    ),
  }));
}

/** 二级目录下文章分页：cid + 页码（从 0 起） */
export async function getTreeArticles(
  cid: number,
  page: number,
  cookie?: string
): Promise<TreeArticlePage> {
  const { result } = await wanRequest(
    articlePageDtoSchema,
    `/article/list/${page}/json`,
    { cookie, query: { cid, page_size: TREE_PAGE_SIZE } }
  );
  const articles: Article[] = result.data.datas.map(toArticle);
  return { articles, over: result.data.over };
}
