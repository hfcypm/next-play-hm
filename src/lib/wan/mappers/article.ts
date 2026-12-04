import type { Article, CollectArticle } from "../models";
import type { ArticleDto, CollectArticleDto } from "../types";

/*
 * 文章域：DTO → UI 模型映射（唯一发生地，逻辑同鸿蒙 ArticleRepository.toArticle）。
 * 分页大小与端点路径在 endpoints.ts；浏览器侧经 /api/wan 代理取数，
 * 因此这里不再保留服务端取数函数（上一版遗留的 getArticles 已无调用方）。
 */

/**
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
      : dto.superChapterName || dto.chapterName;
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

/**
 * 我的收藏：比文章多 originId。非正数（上游没给 / 主动录入的收藏）统一成 -1，
 * 取消收藏时原样提交 —— 上游约定「无 originId 则传 -1」，传 0 会被当成非法值。
 */
export function toCollectArticle(dto: CollectArticleDto): CollectArticle {
  return {
    ...toArticle(dto),
    originId: dto.originId > 0 ? dto.originId : -1,
  };
}
