import { describe, expect, it } from "vitest";
import { toArticle } from "./article";

/*
 * DTO → UI 模型转换回归：author 兜底链与 chapter 拼接（对应鸿蒙
 * ArticleRepository.toArticle 的唯一转换发生地）。
 * base 不含 author/shareUser（两者是每个用例的变量），避免夹具类型缺字段。
 */

const base = {
  id: 1,
  title: "标题",
  superChapterName: "广场Tab",
  chapterName: "自助",
  niceDate: "2026-11-25",
  desc: "",
  link: "https://example.com",
};

describe("toArticle", () => {
  it("author 非空直接使用", () => {
    expect(toArticle({ ...base, author: "张三", shareUser: "李四" }).author).toBe("张三");
  });

  it("author 空 → 取 shareUser", () => {
    expect(toArticle({ ...base, author: "", shareUser: "李四" }).author).toBe("李四");
  });

  it("author 与 shareUser 都空 → 兜底「匿名作者」", () => {
    expect(toArticle({ ...base, author: "", shareUser: "" }).author).toBe("匿名作者");
  });

  it("chapter = super/chapter 拼接", () => {
    expect(toArticle({ ...base, author: "张三", shareUser: "" }).chapter).toBe("广场Tab/自助");
  });

  it("super 为空 → 只显示 chapter", () => {
    expect(
      toArticle({ ...base, author: "张三", shareUser: "", superChapterName: "" }).chapter,
    ).toBe("自助");
  });

  it("chapter 为空 → 不显示 chapter", () => {
    expect(
      toArticle({
        ...base,
        author: "张三",
        shareUser: "",
        superChapterName: "",
        chapterName: "",
      }).chapter,
    ).toBe("");
  });

  it("time 取 niceDate，link 原样透传", () => {
    const article = toArticle({ ...base, author: "张三", shareUser: "" });
    expect(article.time).toBe("2026-11-25");
    expect(article.link).toBe("https://example.com");
  });
});
