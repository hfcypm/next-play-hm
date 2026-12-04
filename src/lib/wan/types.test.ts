import { describe, expect, it } from "vitest";
import {
  articleDtoSchema,
  articlePageDtoSchema,
  bannerListSchema,
  coinInfoDtoSchema,
  coinPageDtoSchema,
  coinRankPageDtoSchema,
  collectPageDtoSchema,
  mySharePageDtoSchema,
  projectDtoSchema,
  treeDtoSchema,
  userDtoSchema,
  userInfoPageDtoSchema,
  wanResultSchema,
  WAN_ERROR_NOT_LOGIN,
  WAN_ERROR_SUCCESS,
} from "./types";

/*
 * DTO 层回归：外部接口的数据不可信。
 * 规则：关键字段（id/title/link/over）严格 —— 错了就让仓库层抛 PARSE；
 * 非关键字段用 .catch() 兜底 —— 缺失/null/类型不符一律回落默认值，页面不崩。
 */

describe("wanResultSchema", () => {
  it("保留 errorCode / errorMsg / data", () => {
    const schema = wanResultSchema(articleDtoSchema);
    expect(
      schema.parse({
        errorCode: 0,
        errorMsg: "",
        data: { id: 1, title: "t", link: "l" },
      }),
    ).toMatchObject({ errorCode: WAN_ERROR_SUCCESS });
    expect(WAN_ERROR_NOT_LOGIN).toBe(-1001);
  });

  it("外壳字段类型不符 → 拒绝（交给上层转 PARSE 错误）", () => {
    const schema = wanResultSchema(articleDtoSchema);
    expect(schema.safeParse({ errorCode: "0", errorMsg: "", data: {} }).success).toBe(false);
  });
});

describe("articleDtoSchema", () => {
  it("关键字段严格：id / title / link 缺失或类型不符 → 拒绝", () => {
    expect(articleDtoSchema.safeParse({ title: "t", link: "l" }).success).toBe(false);
    expect(articleDtoSchema.safeParse({ id: "1", title: "t", link: "l" }).success).toBe(false);
    expect(articleDtoSchema.safeParse({ id: 1, title: "t" }).success).toBe(false);
  });

  it("非关键字段：缺失 / null / 类型不符 → 回落默认值", () => {
    const parsed = articleDtoSchema.parse({
      id: 1,
      title: "t",
      link: "l",
      author: null,
      shareUser: 42,
      superChapterName: undefined,
      chapterName: null,
      niceDate: {},
      desc: null,
    });
    expect(parsed).toEqual({
      id: 1,
      title: "t",
      link: "l",
      author: "",
      shareUser: "",
      superChapterName: "",
      chapterName: "",
      niceDate: "",
      desc: "",
    });
  });
});

describe("articlePageDtoSchema", () => {
  it("over 非布尔 → 兜底 false；分页数字缺失 → 0", () => {
    const parsed = articlePageDtoSchema.parse({
      over: "yes",
      datas: [{ id: 1, title: "t", link: "l" }],
    });
    expect(parsed).toMatchObject({ over: false, curPage: 0, pageCount: 0, total: 0 });
  });

  it("datas 不是数组 → 拒绝（列表结构错误不能静默变空）", () => {
    expect(articlePageDtoSchema.safeParse({ over: false, datas: null }).success).toBe(false);
  });
});

describe("「我的」页 DTO", () => {
  it("积分明细：宽松字段兜底，date 保留毫秒时间戳", () => {
    const parsed = coinPageDtoSchema.parse({
      curPage: 1,
      over: false,
      pageCount: 2,
      total: 25,
      datas: [{ id: 1, coinCount: 12, date: 1764813600000, reason: "签到", desc: null, type: 1 }],
    });
    expect(parsed.datas[0]).toEqual({
      id: 1,
      coinCount: 12,
      date: 1764813600000,
      desc: "",
      reason: "签到",
      type: 1,
      userId: 0,
      userName: "",
    });
  });

  it("积分明细：datas 不是数组 → 拒绝", () => {
    expect(coinPageDtoSchema.safeParse({ datas: null }).success).toBe(false);
  });

  it("我的分享：文章分页挂在 shareArticles 下，coinInfo 被丢弃", () => {
    const parsed = mySharePageDtoSchema.parse({
      coinInfo: { coinCount: 10, level: 1, rank: 2, userId: 3, username: "u" },
      shareArticles: { over: true, total: 1, datas: [{ id: 1, title: "t", link: "l" }] },
    });
    expect(parsed).toEqual({
      shareArticles: {
        curPage: 0,
        over: true,
        pageCount: 0,
        total: 1,
        datas: [
          {
            id: 1,
            title: "t",
            link: "l",
            author: "",
            shareUser: "",
            superChapterName: "",
            chapterName: "",
            niceDate: "",
            desc: "",
          },
        ],
      },
    });
  });

  it("我的分享：缺 shareArticles → 拒绝", () => {
    expect(mySharePageDtoSchema.safeParse({ coinInfo: {} }).success).toBe(false);
  });

  it("我的收藏：比普通文章多 originId（宽松兜底 0，映射层再归一为 -1）", () => {
    const parsed = collectPageDtoSchema.parse({
      over: true,
      datas: [
        { id: 1, title: "t", link: "l", originId: 2333 },
        { id: 2, title: "t", link: "l" },
      ],
    });
    expect(parsed.datas.map((item) => item.originId)).toEqual([2333, 0]);
    expect(collectPageDtoSchema.safeParse({ datas: null }).success).toBe(false);
  });

  it("积分排行榜：rank 可能是字符串数字，统一转成数字；其余字段宽松", () => {
    const parsed = coinRankPageDtoSchema.parse({
      over: false,
      total: 2,
      datas: [
        {
          userId: 2,
          username: "hongyang",
          rank: "1",
          coinCount: 4488,
          level: 45,
          nickname: "鸿洋",
        },
        { userId: 3 },
      ],
    });
    expect(parsed.datas[0]).toEqual({
      userId: 2,
      username: "hongyang",
      rank: 1,
      coinCount: 4488,
      level: 45,
      nickname: "鸿洋",
    });
    expect(parsed.datas[1]).toEqual({
      userId: 3,
      username: "",
      rank: 0,
      coinCount: 0,
      level: 0,
      nickname: "",
    });
    expect(coinRankPageDtoSchema.safeParse({ datas: null }).success).toBe(false);
  });

  it("宽松数字：纯数字字符串转数字；非数字字符串 / null 回落 0", () => {
    expect(coinInfoDtoSchema.parse({ rank: "3", coinCount: "12.5" })).toMatchObject({
      rank: 3,
      coinCount: 12.5,
    });
    expect(coinInfoDtoSchema.parse({ rank: "第三名", coinCount: null, level: "" })).toMatchObject({
      rank: 0,
      coinCount: 0,
      level: 0,
    });
  });
});

describe("其它 DTO", () => {
  it("banner：imagePath 严格，其余宽松", () => {
    expect(bannerListSchema.safeParse([{ id: 1, imagePath: "p" }]).success).toBe(true);
    expect(bannerListSchema.safeParse([{ id: 1 }]).success).toBe(false);
    expect(bannerListSchema.parse([{ id: 1, imagePath: "p", title: null, url: 1 }])[0]).toEqual({
      id: 1,
      imagePath: "p",
      title: "",
      url: "",
      desc: "",
    });
  });

  it("project：author / shareUser / envelopePic 宽松", () => {
    expect(projectDtoSchema.parse({ id: 1, title: "t", link: "l" })).toMatchObject({
      author: "",
      shareUser: "",
      envelopePic: "",
      desc: "",
      niceDate: "",
    });
  });

  it("tree：递归结构，children 异常 → 兜底 []", () => {
    expect(treeDtoSchema.parse({ id: 1, name: "n", children: null })).toEqual({
      id: 1,
      name: "n",
      children: [],
    });
    expect(
      treeDtoSchema.parse({ id: 1, name: "n", children: [{ id: 2, name: "c", children: [] }] })
        .children[0]?.id,
    ).toBe(2);
  });

  it("user / coinInfo / userinfo：coinInfo 与 userInfo 可空，数字兜底 0", () => {
    expect(userDtoSchema.parse({ id: 1, username: "u", coinCount: null })).toMatchObject({
      nickname: "",
      email: "",
      icon: "",
      coinCount: 0,
    });
    expect(coinInfoDtoSchema.parse({})).toEqual({
      coinCount: 0,
      level: 0,
      rank: 0,
      userId: 0,
      username: "",
    });
    // 缺字段时 zod 直接省略键（调用方按 ?? null 处理）
    expect(userInfoPageDtoSchema.parse({})).toEqual({});
    expect(userInfoPageDtoSchema.parse({ coinInfo: null, userInfo: null })).toEqual({
      coinInfo: null,
      userInfo: null,
    });
    expect(
      userInfoPageDtoSchema.parse({ userInfo: { id: 1, username: "u" } }).coinInfo,
    ).toBeUndefined();
  });
});
