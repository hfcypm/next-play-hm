// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PageData } from "@/lib/wan/models";

/*
 * 「我的」页账号数据 hooks 回归：
 * - 三个端点的页码起点：积分 1 / 收藏 0 / 分享 1
 * - over 与空页封口（防触底死循环）、signal 透传、total 透传
 * - RSC 首屏注入时不重拉
 * - 三者共用同一个 queryKey 前缀：登出 / 换号时整体清除，杜绝跨账号串数据
 */

const { apiWanData } = vi.hoisted(() => ({ apiWanData: vi.fn() }));
vi.mock("@/lib/wan/api-client", () => ({ apiWanData }));

const { MINE_QUERY_PREFIX, useCoinRecords, useCollectArticles, useMyShares } =
  await import("./mine-queries");

function coinPage(ids: number[], over: boolean, total = ids.length) {
  return {
    curPage: 1,
    over,
    pageCount: 2,
    total,
    datas: ids.map((id) => ({
      id,
      coinCount: id,
      date: 1764813600000,
      desc: "",
      reason: "签到",
      type: 1,
      userId: 1,
      userName: "u",
    })),
  };
}

function articlePage(ids: number[], over: boolean, total = ids.length) {
  return {
    curPage: 1,
    over,
    pageCount: 2,
    total,
    datas: ids.map((id) => ({
      id,
      title: `标题${id}`,
      author: "",
      shareUser: "分享者",
      superChapterName: "体系",
      chapterName: "二级",
      niceDate: "2026-01-01",
      desc: "",
      link: `https://a/${id}`,
    })),
  };
}

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  // 与 components/providers.tsx 的默认项保持一致（staleTime 30s），否则 initialData 会被视为陈旧而立即重拉
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false } },
  });
  apiWanData.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("useCoinRecords", () => {
  it("首屏 page 1；下一页 page 2；signal 透传；over 封口", async () => {
    apiWanData
      .mockResolvedValueOnce(coinPage([1, 2], false, 25))
      .mockResolvedValueOnce(coinPage([3], true, 25));
    const { result } = renderHook(() => useCoinRecords(), { wrapper });

    await waitFor(() => expect(result.current.data?.pages[0]?.items).toHaveLength(2));
    expect(result.current.data?.pages[0]).toEqual({
      items: [
        { id: 1, coinCount: 1, date: 1764813600000, desc: "", reason: "签到" },
        { id: 2, coinCount: 2, date: 1764813600000, desc: "", reason: "签到" },
      ],
      over: false,
      total: 25,
    });
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/coin/list/1/json");
    expect(apiWanData.mock.calls[0]?.[2]?.signal).toBeInstanceOf(AbortSignal);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(apiWanData.mock.calls[1]?.[1]).toBe("/lg/coin/list/2/json");
    expect(result.current.hasNextPage).toBe(false);
  });

  it("空页视为到底", async () => {
    apiWanData.mockResolvedValue(coinPage([], false));
    const { result } = renderHook(() => useCoinRecords(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("注入 RSC 首屏数据时不发请求", () => {
    const initial: PageData<{ id: number }> = { items: [{ id: 9 }], over: true, total: 1 };
    const { result } = renderHook(() => useCoinRecords(initial as never), { wrapper });
    expect(result.current.data?.pages[0]?.items[0]?.id).toBe(9);
    expect(result.current.hasNextPage).toBe(false);
    expect(apiWanData).not.toHaveBeenCalled();
  });
});

describe("useCollectArticles", () => {
  it("首屏 page 0；下一页 page 1；映射文章", async () => {
    apiWanData
      .mockResolvedValueOnce(articlePage([1], false, 31))
      .mockResolvedValueOnce(articlePage([2], true, 31));
    const { result } = renderHook(() => useCollectArticles(), { wrapper });

    await waitFor(() => expect(result.current.data?.pages[0]?.items).toHaveLength(1));
    expect(result.current.data?.pages[0]?.items[0]).toMatchObject({
      id: 1,
      title: "标题1",
      author: "分享者",
      chapter: "体系/二级",
    });
    expect(result.current.data?.pages[0]?.total).toBe(31);
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/collect/list/0/json?page_size=30");

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(apiWanData.mock.calls[1]?.[1]).toBe("/lg/collect/list/1/json?page_size=30");
    expect(result.current.hasNextPage).toBe(false);
  });

  it("空页视为到底", async () => {
    apiWanData.mockResolvedValue(articlePage([], false));
    const { result } = renderHook(() => useCollectArticles(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });
});

describe("useMyShares", () => {
  it("首屏 page 1；文章分页在 shareArticles 下", async () => {
    apiWanData
      .mockResolvedValueOnce({ shareArticles: articlePage([1], false, 7) })
      .mockResolvedValueOnce({ shareArticles: articlePage([2], true, 7) });
    const { result } = renderHook(() => useMyShares(), { wrapper });

    await waitFor(() => expect(result.current.data?.pages[0]?.items).toHaveLength(1));
    expect(result.current.data?.pages[0]).toMatchObject({ over: false, total: 7 });
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/user/lg/private_articles/1/json?page_size=30");

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(apiWanData.mock.calls[1]?.[1]).toBe("/user/lg/private_articles/2/json?page_size=30");
    expect(result.current.hasNextPage).toBe(false);
  });

  it("空页视为到底", async () => {
    apiWanData.mockResolvedValue({ shareArticles: articlePage([], false) });
    const { result } = renderHook(() => useMyShares(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });
});

describe("queryKey 前缀", () => {
  it("三者都挂在 [wan, mine] 下，按前缀可整体清除", async () => {
    apiWanData.mockImplementation(async (_schema: unknown, path: string) => {
      if (path.startsWith("/lg/coin/list/")) return coinPage([1], true);
      if (path.startsWith("/lg/collect/list/")) return articlePage([1], true);
      return { shareArticles: articlePage([1], true) };
    });
    const coins = renderHook(() => useCoinRecords(), { wrapper });
    const collect = renderHook(() => useCollectArticles(), { wrapper });
    const shares = renderHook(() => useMyShares(), { wrapper });
    await waitFor(() =>
      expect(coins.result.current.isSuccess && collect.result.current.isSuccess).toBe(true),
    );
    await waitFor(() => expect(shares.result.current.isSuccess).toBe(true));

    expect(MINE_QUERY_PREFIX).toEqual(["wan", "mine"]);
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "coins"])).toBeDefined();
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "collect"])).toBeDefined();
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "shares"])).toBeDefined();
    // 公共内容缓存不受影响
    queryClient.setQueryData(["wan", "user"], { id: 1 });

    queryClient.removeQueries({ queryKey: MINE_QUERY_PREFIX });
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "coins"])).toBeUndefined();
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "collect"])).toBeUndefined();
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "shares"])).toBeUndefined();
    expect(queryClient.getQueryData(["wan", "user"])).toEqual({ id: 1 });
  });
});
