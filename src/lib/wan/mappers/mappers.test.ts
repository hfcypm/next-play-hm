import { describe, expect, it } from "vitest";
import { toBanners } from "./banner";
import { toProjectItem, toProjectTabs } from "./project";
import { toTreeChapters } from "./tree";
import { coinRankDisplayName, toCoinRankEntry, toUser } from "./user";
import { toWxChapters } from "./wxarticle";

/*
 * DTO → UI 模型映射回归：这些纯函数是「外部字段 → 界面文案」的唯一转换点，
 * 兜底规则（作者、章节、积分）必须与鸿蒙仓库层一致。
 */

describe("toBanners", () => {
  it("imagePath → imageUrl，url → link", () => {
    expect(
      toBanners([
        { id: 1, title: "活动", imagePath: "https://img/1.png", url: "https://a", desc: "" },
      ]),
    ).toEqual([{ id: 1, title: "活动", imageUrl: "https://img/1.png", link: "https://a" }]);
  });

  it("空数组 → 空数组", () => {
    expect(toBanners([])).toEqual([]);
  });
});

describe("toProjectItem", () => {
  const base = {
    id: 1,
    title: "t",
    desc: "d",
    envelopePic: "cover",
    author: "作者",
    shareUser: "分享者",
    niceDate: "2026-01-01",
    link: "https://a",
  };

  it("有 author 时直接用", () => {
    expect(toProjectItem(base)).toEqual({
      id: 1,
      title: "t",
      desc: "d",
      cover: "cover",
      author: "作者",
      time: "2026-01-01",
      link: "https://a",
    });
  });

  it("author 为空 → 退到 shareUser", () => {
    expect(toProjectItem({ ...base, author: "" }).author).toBe("分享者");
  });

  it("author 与 shareUser 都为空 → 匿名作者", () => {
    expect(toProjectItem({ ...base, author: "", shareUser: "" }).author).toBe("匿名作者");
  });
});

describe("toProjectTabs / toWxChapters", () => {
  it("只保留 id 与 name", () => {
    expect(toProjectTabs([{ id: 294, name: "完整项目" }])).toEqual([{ id: 294, name: "完整项目" }]);
    expect(toWxChapters([{ id: 408, name: "鸿洋" }])).toEqual([{ id: 408, name: "鸿洋" }]);
  });
});

describe("toTreeChapters", () => {
  it("一级分类内嵌二级目录", () => {
    expect(
      toTreeChapters([
        {
          id: 150,
          name: "开发环境",
          children: [
            { id: 60, name: "Android Studio相关", children: [] },
            { id: 61, name: "Gradle", children: [] },
          ],
        },
      ]),
    ).toEqual([
      {
        id: 150,
        name: "开发环境",
        sections: [
          { id: 60, name: "Android Studio相关" },
          { id: 61, name: "Gradle" },
        ],
      },
    ]);
  });

  it("children 缺失（schema 兜底为 []）→ 空 sections", () => {
    expect(toTreeChapters([{ id: 1, name: "n", children: [] }])).toEqual([
      { id: 1, name: "n", sections: [] },
    ]);
  });
});

describe("toUser", () => {
  it("积分/等级/排名来自 coinInfo（登录/注册响应没有，兜底 0）", () => {
    expect(
      toUser(
        { id: 7, username: "wendell", nickname: "W", email: "e", icon: "i", coinCount: 999 },
        { coinCount: 120, level: 3, rank: 42 },
      ),
    ).toEqual({
      id: 7,
      username: "wendell",
      nickname: "W",
      email: "e",
      icon: "i",
      coinCount: 120,
      level: 3,
      rank: 42,
    });
  });
});

describe("toCoinRankEntry", () => {
  const entry = {
    userId: 2,
    username: "hongyangAndroid",
    nickname: "鸿洋",
    rank: 1,
    coinCount: 4488,
    level: 45,
  };

  it("字段一一对应", () => {
    expect(toCoinRankEntry(entry)).toEqual(entry);
  });

  it("展示名：昵称优先，空白昵称回落用户名", () => {
    expect(coinRankDisplayName(toCoinRankEntry(entry))).toBe("鸿洋");
    expect(coinRankDisplayName(toCoinRankEntry({ ...entry, nickname: "   " }))).toBe(
      "hongyangAndroid",
    );
  });
});
