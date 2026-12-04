import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * 「我的」页服务端预取回归：
 * - 用户态请求必须带 cookie、恒 no-store、独立预算（4s / 不重试）
 * - -1001（未登录 / 会话失效）与任何异常都收敛为 null —— 预取永不 reject，页面永不 500
 * - 三个端点的页码起点：积分 1、收藏 0、分享 1
 */

const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

function coinPage(over: boolean, total: number) {
  return {
    errorCode: 0,
    errorMsg: "",
    data: {
      curPage: 1,
      over,
      pageCount: 2,
      total,
      datas: [{ id: 9, coinCount: 12, date: 1764813600000, desc: "", reason: "签到", type: 1 }],
    },
  };
}

function articlePage(over: boolean, total: number) {
  return {
    errorCode: 0,
    errorMsg: "",
    data: {
      curPage: 1,
      over,
      pageCount: 1,
      total,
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
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const { fetchCoinPage, fetchCollectPage, fetchMyShares, MINE_PREFETCH_TIMEOUT_MS } =
  await import("./mine");

function callInfo(index = 0) {
  const call = fetchMock.mock.calls[index];
  return {
    url: String(call?.[0]),
    init: (call?.[1] ?? {}) as RequestInit & { next?: unknown },
  };
}

describe("fetchCoinPage", () => {
  it("带 cookie 请求 /lg/coin/list/1/json，恒 no-store、不重试、4s 预算", async () => {
    fetchMock.mockResolvedValue(json(coinPage(false, 25)));
    const page = await fetchCoinPage("JSESSIONID=abc; loginUserName=u");

    expect(page).toEqual({
      items: [{ id: 9, coinCount: 12, date: 1764813600000, desc: "", reason: "签到" }],
      over: false,
      total: 25,
    });
    const { url, init } = callInfo();
    expect(url).toContain("/lg/coin/list/1/json");
    expect((init.headers as Record<string, string>).cookie).toBe("JSESSIONID=abc; loginUserName=u");
    expect(init.cache).toBe("no-store");
    expect(init.next).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(MINE_PREFETCH_TIMEOUT_MS).toBe(4_000);
  });

  it("页码从 1 起，可显式指定", async () => {
    fetchMock.mockResolvedValue(json(coinPage(true, 25)));
    await fetchCoinPage("c", 3);
    expect(callInfo().url).toContain("/lg/coin/list/3/json");
  });

  it("-1001 未登录 → null（不抛错）", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: -1001, errorMsg: "请先登录", data: null }));
    await expect(fetchCoinPage("c")).resolves.toBeNull();
  });

  it("其它业务码 → null", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: -1, errorMsg: "失败", data: null }));
    await expect(fetchCoinPage("c")).resolves.toBeNull();
  });

  it("传输失败（网络不可达）→ null，且不重试", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchCoinPage("c")).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("结构不符 → null", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: 0, errorMsg: "", data: { datas: null } }));
    await expect(fetchCoinPage("c")).resolves.toBeNull();
  });

  it("上游非 2xx → null", async () => {
    fetchMock.mockResolvedValue(new Response("oops", { status: 500 }));
    await expect(fetchCoinPage("c")).resolves.toBeNull();
  });
});

describe("fetchCollectPage", () => {
  it("页码从 0 起，映射文章并保留 over / total", async () => {
    fetchMock.mockResolvedValue(json(articlePage(true, 1)));
    const page = await fetchCollectPage("c");
    expect(page).toEqual({
      items: [
        {
          id: 1,
          title: "标题",
          author: "分享者",
          chapter: "体系/二级",
          time: "2026-01-01",
          desc: "d",
          link: "https://a",
        },
      ],
      over: true,
      total: 1,
    });
    expect(callInfo().url).toContain("/lg/collect/list/0/json?page_size=30");
  });

  it("失败 → null", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchCollectPage("c", 2)).resolves.toBeNull();
  });
});

describe("fetchMyShares", () => {
  it("页码从 1 起，文章分页在 shareArticles 下", async () => {
    fetchMock.mockResolvedValue(
      json({
        errorCode: 0,
        errorMsg: "",
        data: {
          coinInfo: { coinCount: 1, level: 1, rank: 1, userId: 1, username: "u" },
          shareArticles: articlePage(false, 7).data,
        },
      }),
    );
    const page = await fetchMyShares("c");
    expect(page?.over).toBe(false);
    expect(page?.total).toBe(7);
    expect(page?.items[0]).toMatchObject({ id: 1, author: "分享者" });
    expect(callInfo().url).toContain("/user/lg/private_articles/1/json?page_size=30");
  });

  it("缺 shareArticles → null", async () => {
    fetchMock.mockResolvedValue(json({ errorCode: 0, errorMsg: "", data: { coinInfo: {} } }));
    await expect(fetchMyShares("c")).resolves.toBeNull();
  });
});
