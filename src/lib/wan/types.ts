import { z } from "zod";

/*
 * wanandroid DTO 层：zod schema 定义外部接口的真实结构。
 * 复刻鸿蒙工程 data/ 下各 *Dto.ets。
 * 外部数据不可信：非关键字段用 .catch() 兜底（缺失/类型不符/为 null 一律回落默认值），
 * 关键字段（id/title/link/over）保持严格，解析失败由仓库层统一抛 WanError(PARSE)。
 */

/** wanandroid 统一响应外壳：errorCode === 0 成功，-1001 未登录 */
export function wanResultSchema<T extends z.ZodType>(data: T) {
  return z.object({
    errorCode: z.number(),
    errorMsg: z.string(),
    data,
  });
}
export interface WanResult<T> {
  errorCode: number;
  errorMsg: string;
  data: T;
}

/** wanandroid 约定：-1001 表示未登录或登录态失效 */
export const WAN_ERROR_NOT_LOGIN = -1001;
export const WAN_ERROR_SUCCESS = 0;

/** 宽松字符串：null/缺失/类型不符一律回落 ""（对应鸿蒙 DTO 可空字段的兜底） */
const looseString = z.string().catch("");
/**
 * 宽松数字：数字原样；纯数字字符串转成数字（上游偶尔把 rank 下发成 "3"）；
 * 其余（null / 缺失 / 类型不符）一律回落 0
 */
const looseNumber = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^-?\d+(\.\d+)?$/)
      .transform(Number),
  ])
  .catch(0);

/** /article/list/{page}/json 单条文章 */
export const articleDtoSchema = z.object({
  id: z.number(),
  title: z.string(),
  author: looseString,
  shareUser: looseString,
  superChapterName: looseString,
  chapterName: looseString,
  niceDate: looseString,
  desc: looseString,
  link: z.string(),
});
export type ArticleDto = z.infer<typeof articleDtoSchema>;

/** 分页文章列表（首页文章流 / 体系二级目录文章） */
export const articlePageDtoSchema = z.object({
  curPage: looseNumber,
  over: z.boolean().catch(false),
  pageCount: looseNumber,
  total: looseNumber,
  datas: z.array(articleDtoSchema),
});
export type ArticlePageDto = z.infer<typeof articlePageDtoSchema>;

/** /banner/json 轮播图（data 为数组） */
export const bannerListSchema = z.array(
  z.object({
    id: z.number(),
    title: looseString,
    imagePath: z.string(),
    url: looseString,
    desc: looseString,
  }),
);
export type BannerDto = z.infer<typeof bannerListSchema.element>;

/** /project/tree/json 项目分类（data 为数组） */
export const projectTabListSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
  }),
);
export type ProjectTabDto = z.infer<typeof projectTabListSchema.element>;

/** /project/list/{page}/json 单条项目 */
export const projectDtoSchema = z.object({
  id: z.number(),
  title: z.string(),
  desc: looseString,
  envelopePic: looseString,
  author: looseString,
  shareUser: looseString,
  niceDate: looseString,
  link: z.string(),
});
export type ProjectDto = z.infer<typeof projectDtoSchema>;

export const projectPageDtoSchema = z.object({
  curPage: looseNumber,
  over: z.boolean().catch(false),
  total: looseNumber,
  datas: z.array(projectDtoSchema),
});
export type ProjectPageDto = z.infer<typeof projectPageDtoSchema>;

/** /tree/json 体系树（递归结构：一级分类内嵌二级目录） */
export type TreeDto = {
  id: number;
  name: string;
  children: TreeDto[];
};

export const treeDtoSchema: z.ZodType<TreeDto> = z.lazy(() =>
  z.object({
    id: z.number(),
    name: z.string(),
    children: z.array(treeDtoSchema).catch([]),
  }),
);

/** /user/login、/user/register 返回的用户信息 */
export const userDtoSchema = z.object({
  id: z.number(),
  username: z.string(),
  nickname: looseString,
  email: looseString,
  icon: looseString,
  coinCount: looseNumber,
});
export type UserDto = z.infer<typeof userDtoSchema>;

/** userinfo 的 coinInfo 节点：积分/等级/排名 */
export const coinInfoDtoSchema = z.object({
  coinCount: looseNumber,
  level: looseNumber,
  rank: looseNumber,
  userId: looseNumber,
  username: looseString,
});
export type CoinInfoDto = z.infer<typeof coinInfoDtoSchema>;

/** /user/lg/userinfo/json 嵌套结构（coinInfo 与 userInfo 平级，非扁平） */
export const userInfoPageDtoSchema = z.object({
  coinInfo: coinInfoDtoSchema.nullish(),
  userInfo: userDtoSchema.nullish(),
});
export type UserInfoPageDto = z.infer<typeof userInfoPageDtoSchema>;

/** /lg/coin/list/{page}/json 单条积分记录 */
export const coinRecordDtoSchema = z.object({
  id: looseNumber,
  coinCount: looseNumber,
  /** 毫秒时间戳 */
  date: looseNumber,
  desc: looseString,
  reason: looseString,
  type: looseNumber,
  userId: looseNumber,
  userName: looseString,
});
export type CoinRecordDto = z.infer<typeof coinRecordDtoSchema>;

/** 积分明细分页（/lg/coin/list/{page}/json） */
export const coinPageDtoSchema = z.object({
  curPage: looseNumber,
  over: z.boolean().catch(false),
  pageCount: looseNumber,
  total: looseNumber,
  datas: z.array(coinRecordDtoSchema),
});
export type CoinPageDto = z.infer<typeof coinPageDtoSchema>;

/**
 * 我的分享（/user/lg/private_articles/{page}/json）：与「他人分享」同构，
 * 文章分页挂在 shareArticles 下，coinInfo 是当前用户的积分快照（这里不需要，丢弃即可）。
 */
export const mySharePageDtoSchema = z.object({
  shareArticles: articlePageDtoSchema,
});
export type MySharePageDto = z.infer<typeof mySharePageDtoSchema>;

/**
 * 我的收藏条目（/lg/collect/list/{page}/json）：比普通文章多 originId ——
 * 取消收藏时要和收藏记录 id 一起提交；主动录入的收藏没有原文章，上游给 -1 或干脆不给。
 */
export const collectArticleDtoSchema = articleDtoSchema.extend({
  originId: looseNumber,
});
export type CollectArticleDto = z.infer<typeof collectArticleDtoSchema>;

export const collectPageDtoSchema = articlePageDtoSchema.extend({
  datas: z.array(collectArticleDtoSchema),
});
export type CollectPageDto = z.infer<typeof collectPageDtoSchema>;

/** /coin/rank/{page}/json 单条排行（rank 上游可能下发字符串，统一按宽松数字处理） */
export const coinRankEntryDtoSchema = z.object({
  coinCount: looseNumber,
  level: looseNumber,
  nickname: looseString,
  rank: looseNumber,
  userId: looseNumber,
  username: looseString,
});
export type CoinRankEntryDto = z.infer<typeof coinRankEntryDtoSchema>;

/** 积分排行榜分页（/coin/rank/{page}/json，page 从 1 起） */
export const coinRankPageDtoSchema = z.object({
  curPage: looseNumber,
  over: z.boolean().catch(false),
  pageCount: looseNumber,
  total: looseNumber,
  datas: z.array(coinRankEntryDtoSchema),
});
export type CoinRankPageDto = z.infer<typeof coinRankPageDtoSchema>;

/** /wxarticle/chapters/json 公众号分类（data 为数组） */
export const wxChapterListSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
  }),
);
export type WxChapterDto = z.infer<typeof wxChapterListSchema.element>;
