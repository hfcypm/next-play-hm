/*
 * UI 模型层：复刻鸿蒙 data/ 下各模型类（Article/Banner/…）。
 * DTO → UI 模型的转换只发生在各仓库文件内（与鸿蒙约定一致），本文件只定义形状。
 */

/** 文章（首页文章流 / 体系二级目录文章共用） */
export interface Article {
  id: number;
  title: string;
  author: string;
  /** 章节：superChapterName/chapterName 拼接 */
  chapter: string;
  /** niceDate 原样展示 */
  time: string;
  desc: string;
  link: string;
}

/** 我的收藏条目：比文章多 originId（取消收藏时随表单提交） */
export interface CollectArticle extends Article {
  /** 收藏前原文章的 id；主动录入的收藏没有原文章，为 -1（上游约定） */
  originId: number;
}

/** 轮播图 */
export interface Banner {
  id: number;
  title: string;
  imageUrl: string;
  link: string;
}

/** 项目分类标签 */
export interface ProjectTab {
  id: number;
  name: string;
}

/** 项目条目 */
export interface ProjectItem {
  id: number;
  title: string;
  desc: string;
  cover: string;
  author: string;
  time: string;
  link: string;
}

/** 体系一级分类 + 二级目录 */
export interface TreeChapter {
  id: number;
  name: string;
  sections: TreeSection[];
}
export interface TreeSection {
  id: number;
  name: string;
}

export interface TreeArticlePage {
  articles: Article[];
  over: boolean;
}

export interface ArticlePage {
  articles: Article[];
  over: boolean;
}

/** 列表分页（服务端预取与客户端 hooks 共用）：items + over 封口标记 + 可选总数 */
export interface PageData<T> {
  items: T[];
  over: boolean;
  /** 上游返回的记录总数（部分接口没有，此时为 undefined） */
  total?: number;
}

export interface ProjectPage {
  items: ProjectItem[];
  over: boolean;
}

/** 公众号分类 */
export interface WxChapter {
  id: number;
  name: string;
}

/** 可序列化的用户模型（对应鸿蒙 User.toJson / AppStorage 'wanUser'） */
export interface User {
  id: number;
  username: string;
  nickname: string;
  email: string;
  icon: string;
  coinCount: number;
  level: number;
  rank: number;
}

/** 积分明细记录（/lg/coin/list） */
export interface CoinRecord {
  id: number;
  /** 本次变动（正数 = 获得） */
  coinCount: number;
  /** 毫秒时间戳 */
  date: number;
  desc: string;
  reason: string;
}

/** 积分排行榜条目（/coin/rank） */
export interface CoinRankEntry {
  userId: number;
  username: string;
  nickname: string;
  rank: number;
  coinCount: number;
  level: number;
}

/** 昵称优先兜底用户名（对应鸿蒙 User.displayName） */
export function userDisplayName(user: User | null): string {
  if (!user) {
    return "";
  }
  const nickname = user.nickname.trim();
  return nickname === "" ? user.username : nickname;
}
