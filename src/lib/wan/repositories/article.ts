import { wanRequest } from "../client";
import type { Article, ArticlePage } from "../models";
import { articlePageDtoSchema, type ArticleDto } from "../types";

/*
 * 文章仓库：复刻鸿蒙 ArticleRepository。
 * 原 App 在仓库内置分页缓冲器（接口 20/页、UI 每次消费 30）；Web 版改为直接传
 * page_size=30（同一接口体系二级目录已验证支持该参数），每次取一页，over 封口，
 * 对外行为（触底加载/到底停）一致，省掉缓冲层。
 */

export const ARTICLE_PAGE_SIZE = 30;

/**
 * DTO → UI 模型转换唯一发生地（逻辑同鸿蒙 ArticleRepository.toArticle）：
 * author 空取 shareUser 再兜底「匿名作者」；chapter 为 super/chapter 拼接。
 */
export function toArticle(dto: ArticleDto): Article {
  let author = dto.author;
  if (author === "") {
    author = dto.shareUser;
  }
  if (author === "") {
    author = "匿名作者";
  }
  const chapter =
    dto.superChapterName !== "" && dto.chapterName !== ""
      ? `${dto.superChapterName}/${dto.chapterName}`
      : (dto.superChapterName || dto.chapterName);
  return {
    id: dto.id,
    title: dto.title,
    author,
    chapter,
    time: dto.niceDate,
    desc: dto.desc,
    link: dto.link,
  };
}

/** 首页文章流分页：page 从 0 起 */
export async function getArticles(
  page: number,
  cookie?: string
): Promise<ArticlePage> {
  const { result } = await wanRequest(
    articlePageDtoSchema,
    `/article/list/${page}/json`,
    { cookie, query: { page_size: ARTICLE_PAGE_SIZE } }
  );
  return { articles: result.data.datas.map(toArticle), over: result.data.over };
}
