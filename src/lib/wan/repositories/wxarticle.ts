import { wanRequest } from "../client";
import type { Article, WxChapter } from "../models";
import {
  articlePageDtoSchema,
  wxChapterListSchema,
} from "../types";
import { toArticle } from "./article";

/*
 * 公众号仓库：原版鸿蒙此页为占位（未实现），按已确认决策用真实接口补全。
 * 体系沿用项目页模式：分类胶囊 + 文章分页列表。
 */

export const WX_PAGE_SIZE = 30;

/** 公众号分类：一次全量 */
export async function getWxChapters(cookie?: string): Promise<WxChapter[]> {
  const { result } = await wanRequest(wxChapterListSchema, "/wxarticle/chapters/json", {
    cookie,
  });
  return result.data.map((dto) => ({ id: dto.id, name: dto.name }));
}

/** 公众号文章分页：公众号 id + 页码（从 1 起） */
export async function getWxArticles(
  id: number,
  page: number,
  cookie?: string
): Promise<{ articles: Article[]; over: boolean }> {
  const { result } = await wanRequest(
    articlePageDtoSchema,
    `/wxarticle/list/${id}/${page}/json`,
    { cookie, query: { page_size: WX_PAGE_SIZE } }
  );
  return {
    articles: result.data.datas.map(toArticle),
    over: result.data.over,
  };
}
