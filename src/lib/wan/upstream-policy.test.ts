import { describe, expect, it } from "vitest";
import { wanEndpoints } from "./endpoints";
import { ALLOWED_UPSTREAM_PREFIXES, classifyUpstreamPath } from "./upstream-policy";

/*
 * 契约测试：端点注册表 ↔ 代理白名单 ↔ 缓存分层。
 * 新增端点如果忘了加白名单（或把用户态接口误标成可公共缓存），这里直接失败。
 */

const samples: [name: string, path: string][] = [
  ["articleList", wanEndpoints.articleList(0)],
  ["treeArticles", wanEndpoints.treeArticles(60, 0)],
  ["banners", wanEndpoints.banners()],
  ["projectTabs", wanEndpoints.projectTabs()],
  ["projectList", wanEndpoints.projectList(294, 1)],
  ["wxChapters", wanEndpoints.wxChapters()],
  ["wxArticleList", wanEndpoints.wxArticleList(408, 1)],
  ["tree", wanEndpoints.tree()],
  ["userInfo", wanEndpoints.userInfo()],
  ["coinList", wanEndpoints.coinList(1)],
  ["coinRank", wanEndpoints.coinRank(1)],
  ["collectList", wanEndpoints.collectList(0)],
  ["uncollect", wanEndpoints.uncollect(2805)],
  ["myShares", wanEndpoints.myShares(1)],
  ["addShare", wanEndpoints.addShare()],
  ["deleteShare", wanEndpoints.deleteShare(9)],
  ["login", wanEndpoints.login()],
  ["register", wanEndpoints.register()],
  ["logout", wanEndpoints.logout()],
];

describe("上游路径策略", () => {
  it.each(samples)("端点 %s 在代理白名单内", (_name, path) => {
    expect(classifyUpstreamPath(path).allowed).toBe(true);
  });

  it.each([
    ["login", wanEndpoints.login()],
    ["register", wanEndpoints.register()],
    ["logout", wanEndpoints.logout()],
    ["userInfo", wanEndpoints.userInfo()],
    ["coinList", wanEndpoints.coinList(1)],
    ["collectList", wanEndpoints.collectList(0)],
    ["uncollect", wanEndpoints.uncollect(2805)],
    ["myShares", wanEndpoints.myShares(1)],
    ["addShare", wanEndpoints.addShare()],
    ["deleteShare", wanEndpoints.deleteShare(9)],
  ])("用户态端点 %s 标记为 session（恒 no-store）", (_name, path) => {
    expect(classifyUpstreamPath(path)).toMatchObject({ allowed: true, session: true });
  });

  it.each([
    ["banners", wanEndpoints.banners()],
    ["tree", wanEndpoints.tree()],
    ["articleList", wanEndpoints.articleList(0)],
    ["coinRank", wanEndpoints.coinRank(1)],
  ])("公共内容端点 %s 不带会话（可进数据缓存）", (_name, path) => {
    expect(classifyUpstreamPath(path)).toMatchObject({ allowed: true, session: false });
  });

  it("端点表里的每个函数都出现在契约样本中（新增端点必须补样本）", () => {
    expect(samples.map(([name]) => name).sort()).toEqual(Object.keys(wanEndpoints).sort());
  });

  it("白名单外路径一律拒绝", () => {
    for (const path of ["/", "/admin", "/articles", "/User/lg/userinfo/json"]) {
      expect(classifyUpstreamPath(path).allowed, path).toBe(false);
    }
  });

  it("规范化后逃出白名单的路径一律拒绝（.. / 编码点段 / 主机逃逸 / 非法编码）", () => {
    for (const path of [
      "/article/../admin",
      "/article/%2e%2e/admin",
      "/article/..%2fadmin",
      "/article/%2e%2e%2fadmin",
      "/user/../../admin",
      "//evil.example/article/list/0/json",
      "/\\evil.example/x",
      "/article/%zz/json",
    ]) {
      expect(classifyUpstreamPath(path).allowed, path).toBe(false);
    }
  });

  it("白名单内的正常路径（含查询串、多余斜杠）保持放行", () => {
    expect(classifyUpstreamPath("/article/list/0/json?cid=1&page_size=30")).toMatchObject({
      allowed: true,
      segment: "article",
      session: false,
    });
    expect(classifyUpstreamPath("/user//login")).toMatchObject({
      allowed: true,
      segment: "user",
      session: true,
    });
    // 协议相对 URL（//host/path）本质是换主机，不是「多余斜杠」
    expect(classifyUpstreamPath("//user/login").allowed).toBe(false);
  });

  it("白名单前缀没有多余或重复项", () => {
    expect(new Set(ALLOWED_UPSTREAM_PREFIXES).size).toBe(ALLOWED_UPSTREAM_PREFIXES.length);
    expect([...ALLOWED_UPSTREAM_PREFIXES].sort()).toEqual([
      "article",
      "banner",
      "coin",
      "lg",
      "project",
      "tree",
      "user",
      "wxarticle",
    ]);
  });
});
