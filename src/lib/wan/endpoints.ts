/*
 * wanandroid 端点注册表：服务端仓库与浏览器 hooks 共用的唯一路径来源。
 * 以前端点字符串散落在 wan-queries.ts / tree-detail-view.tsx / repositories/* 三处，
 * 改路径要同步三份；现在只改这里。
 */

/** 文章流分页大小（原 App 接口 20/页 + 缓冲器，Web 版直接 page_size=30） */
export const ARTICLE_PAGE_SIZE = 30;
export const PROJECT_PAGE_SIZE = 30;
export const WX_PAGE_SIZE = 30;
export const TREE_PAGE_SIZE = 30;
export const COLLECT_PAGE_SIZE = 30;
export const SHARE_PAGE_SIZE = 30;

export const wanEndpoints = {
  /** 首页文章流：page 从 0 起 */
  articleList: (page: number) => `/article/list/${page}/json?page_size=${ARTICLE_PAGE_SIZE}`,
  /** 体系二级目录文章：cid + page（从 0 起） */
  treeArticles: (cid: number, page: number) =>
    `/article/list/${page}/json?cid=${cid}&page_size=${TREE_PAGE_SIZE}`,
  /** 轮播图（一次全量） */
  banners: () => "/banner/json",
  /** 项目分类（一次全量） */
  projectTabs: () => "/project/tree/json",
  /** 项目列表：page 从 1 起 */
  projectList: (cid: number, page: number) =>
    `/project/list/${page}/json?cid=${cid}&page_size=${PROJECT_PAGE_SIZE}`,
  /** 公众号分类（一次全量） */
  wxChapters: () => "/wxarticle/chapters/json",
  /** 公众号文章：page 从 1 起 */
  wxArticleList: (id: number, page: number) =>
    `/wxarticle/list/${id}/${page}/json?page_size=${WX_PAGE_SIZE}`,
  /** 体系树（一级分类 + 内嵌二级，一次全量） */
  tree: () => "/tree/json",
  /** 登录用户信息（-1001 = 未登录） */
  userInfo: () => "/user/lg/userinfo/json",
  /** 积分明细：page 从 1 起（不传 page_size，沿用上游默认页长） */
  coinList: (page: number) => `/lg/coin/list/${page}/json`,
  /** 积分排行榜：page 从 1 起（公开接口，不带会话） */
  coinRank: (page: number) => `/coin/rank/${page}/json`,
  /** 我的收藏：page 从 0 起 */
  collectList: (page: number) => `/lg/collect/list/${page}/json?page_size=${COLLECT_PAGE_SIZE}`,
  /**
   * 取消收藏（我的收藏列表内）：id 为收藏记录 id；
   * originId 为收藏前原文章的 id，主动录入的收藏传 -1（表单参数）
   */
  uncollect: (id: number) => `/lg/uncollect/${id}/json`,
  /** 我的分享：page 从 1 起 */
  myShares: (page: number) => `/user/lg/private_articles/${page}/json?page_size=${SHARE_PAGE_SIZE}`,
  /** 新增分享（表单参数 title / link） */
  addShare: () => "/lg/user_article/add/json",
  /** 删除分享：id 为分享文章 id */
  deleteShare: (id: number) => `/lg/user_article/delete/${id}/json`,
  login: () => "/user/login",
  register: () => "/user/register",
  logout: () => "/user/logout/json",
} as const;
