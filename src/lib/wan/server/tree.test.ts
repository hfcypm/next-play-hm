import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * 体系域服务端取数：唯一仍在 RSC 里直连上游的域。
 * 回归点：zod 校验 + 映射 + 缓存参数（5 分钟 / 2 分钟、同一个公共 tag）。
 */

const { unstable_cache } = vi.hoisted(() => ({
  unstable_cache: vi.fn(
    (
      fn: (...args: never[]) => unknown,
      keyParts: readonly string[],
      options: { revalidate: number; tags: string[] },
    ) => {
      void keyParts;
      void options;
      return fn;
    },
  ),
}));
vi.mock("next/cache", () => ({ unstable_cache }));

const { fetchTreeArticles, fetchTrees } = await import("./tree");

// unstable_cache 的调用发生在模块导入时（顶层），而 vitest 会在每个用例前清空 mock 记录，
// 所以在导入后立刻把调用参数快照下来
const cacheCalls = unstable_cache.mock.calls.map(([, keyParts, options]) => ({
  keyParts,
  options,
}));

const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchTrees", () => {
  it("请求 /tree/json 并映射为一级分类 + 二级目录", async () => {
    fetchMock.mockResolvedValue(
      json({
        errorCode: 0,
        errorMsg: "",
        data: [{ id: 150, name: "开发环境", children: [{ id: 60, name: "Gradle", children: [] }] }],
      }),
    );
    await expect(fetchTrees()).resolves.toEqual([
      { id: 150, name: "开发环境", sections: [{ id: 60, name: "Gradle" }] },
    ]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/tree/json");
  });

  it("业务码非 0 → 抛错（失败不写缓存）", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: -1, errorMsg: "失败", data: null }));
    await expect(fetchTrees()).rejects.toMatchObject({ kind: "business", code: -1 });
  });

  it("结构不符 → PARSE 错误", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: 0, errorMsg: "", data: [{ id: "x" }] }));
    await expect(fetchTrees()).rejects.toMatchObject({ kind: "parse" });
  });
});

describe("fetchTreeArticles", () => {
  it("请求带 cid 与 page_size=30，映射文章并保留 over", async () => {
    fetchMock.mockResolvedValue(
      json({
        errorCode: 0,
        errorMsg: "",
        data: {
          curPage: 1,
          over: true,
          pageCount: 1,
          total: 1,
          datas: [
            {
              id: 1,
              title: "标题",
              author: "",
              shareUser: "分享者",
              superChapterName: "体系",
              chapterName: "二级",
              niceDate: "2026-01-01",
              desc: "d",
              link: "https://a",
            },
          ],
        },
      }),
    );
    const page = await fetchTreeArticles(60, 0);
    expect(page.over).toBe(true);
    expect(page.articles[0]).toMatchObject({ author: "分享者", chapter: "体系/二级" });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/article/list/0/json?cid=60&page_size=30",
    );
  });
});

describe("缓存包装", () => {
  it("getTrees：5 分钟 + 公共 tag；getTreeArticles：2 分钟 + 公共 tag（cid 作为参数进缓存键）", () => {
    expect(cacheCalls).toEqual([
      { keyParts: ["wan", "tree"], options: { revalidate: 300, tags: ["wan-public"] } },
      { keyParts: ["wan", "tree-articles"], options: { revalidate: 120, tags: ["wan-public"] } },
    ]);
  });
});
