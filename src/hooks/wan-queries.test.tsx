// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/zh";

/*
 * 客户端数据 hooks 回归：分页封口、banner 降级、-1001 → null、
 * 取消信号透传、登录/注册/登出的缓存失效。
 */

const { apiWan, apiWanData, apiWanForm, apiWanGet } = vi.hoisted(() => ({
  apiWan: vi.fn(),
  apiWanData: vi.fn(),
  apiWanForm: vi.fn(),
  apiWanGet: vi.fn(),
}));
vi.mock("@/lib/wan/api-client", () => ({ apiWan, apiWanData, apiWanForm, apiWanGet }));

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

const {
  useBanners,
  useHomeArticles,
  useLogin,
  useLogout,
  useProjectArticles,
  useProjectTabs,
  useRegister,
  useTrees,
  useUser,
  useWxArticles,
  useWxChapters,
} = await import("./wan-queries");
const { MINE_QUERY_PREFIX } = await import("./mine-queries");

function article(id: number) {
  return {
    id,
    title: `标题${id}`,
    author: "作者",
    shareUser: "",
    superChapterName: "体系",
    chapterName: "二级",
    niceDate: "2026-01-01",
    desc: "",
    link: `https://a/${id}`,
  };
}

function articlePage(ids: number[], over: boolean) {
  return { curPage: 1, over, pageCount: 1, total: ids.length, datas: ids.map(article) };
}

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="zh" messages={messages}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}

beforeEach(() => {
  // 与 components/providers.tsx 的默认项保持一致（staleTime 30s），否则 initialData 会被视为陈旧而立即重拉
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false } },
  });
  apiWan.mockReset();
  apiWanData.mockReset();
  apiWanForm.mockReset();
  apiWanGet.mockReset();
  push.mockReset();
  refresh.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("useHomeArticles", () => {
  it("首屏 page 0；未到底则 hasNextPage；下一页请求 page 1；signal 透传", async () => {
    apiWanData
      .mockResolvedValueOnce(articlePage([1, 2], false))
      .mockResolvedValueOnce(articlePage([3], true));
    const { result } = renderHook(() => useHomeArticles(), { wrapper });

    await waitFor(() => expect(result.current.data?.pages[0]?.items).toHaveLength(2));
    expect(result.current.data?.pages[0]?.items[0]).toMatchObject({ id: 1, chapter: "体系/二级" });
    expect(result.current.hasNextPage).toBe(true);
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/article/list/0/json?page_size=30");
    expect(apiWanData.mock.calls[0]?.[2]?.signal).toBeInstanceOf(AbortSignal);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(apiWanData.mock.calls[1]?.[1]).toBe("/article/list/1/json?page_size=30");
    // over=true → 封口，不再请求
    expect(result.current.hasNextPage).toBe(false);
  });

  it("空页视为到底（防触底死循环）", async () => {
    apiWanData.mockResolvedValue(articlePage([], false));
    const { result } = renderHook(() => useHomeArticles(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("注入 RSC 首屏数据时不发请求", () => {
    const { result } = renderHook(
      () =>
        useHomeArticles({
          items: [{ id: 9, title: "t", author: "", chapter: "", time: "", desc: "", link: "" }],
          over: false,
        }),
      { wrapper },
    );
    expect(result.current.data?.pages[0]?.items[0]?.id).toBe(9);
    expect(apiWanData).not.toHaveBeenCalled();
  });
});

describe("useBanners", () => {
  it("成功：映射为 UI 模型", async () => {
    apiWanData.mockResolvedValue([{ id: 1, title: "活动", imagePath: "p", url: "u", desc: "" }]);
    const { result } = renderHook(() => useBanners(), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toEqual([{ id: 1, title: "活动", imageUrl: "p", link: "u" }]),
    );
  });

  it("失败：静默降级为空数组，不进错误态（不影响文章流）", async () => {
    apiWanData.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useBanners(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
    expect(result.current.isError).toBe(false);
  });
});

describe("分类 / 体系", () => {
  it("useProjectTabs / useWxChapters / useTrees 各自映射", async () => {
    apiWanData.mockImplementation(async (schema: unknown, path: string) => {
      if (path === "/project/tree/json") return [{ id: 294, name: "完整项目" }];
      if (path === "/wxarticle/chapters/json") return [{ id: 408, name: "鸿洋" }];
      return [{ id: 150, name: "开发环境", children: [{ id: 60, name: "Gradle", children: [] }] }];
    });
    const tabs = renderHook(() => useProjectTabs(), { wrapper });
    const chapters = renderHook(() => useWxChapters(), { wrapper });
    const trees = renderHook(() => useTrees(), { wrapper });

    await waitFor(() => expect(tabs.result.current.data).toEqual([{ id: 294, name: "完整项目" }]));
    await waitFor(() => expect(chapters.result.current.data).toEqual([{ id: 408, name: "鸿洋" }]));
    await waitFor(() =>
      expect(trees.result.current.data).toEqual([
        { id: 150, name: "开发环境", sections: [{ id: 60, name: "Gradle" }] },
      ]),
    );
  });
});

describe("useProjectArticles / useWxArticles", () => {
  it("cid 为 null → 不请求", () => {
    const { result } = renderHook(() => useProjectArticles(null), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("项目列表 page 从 1 起，下一页为 2", async () => {
    apiWanData.mockResolvedValue({
      curPage: 1,
      over: false,
      total: 2,
      datas: [
        {
          id: 1,
          title: "t",
          desc: "",
          envelopePic: "",
          author: "",
          shareUser: "分享者",
          niceDate: "",
          link: "l",
        },
      ],
    });
    const { result } = renderHook(() => useProjectArticles(294), { wrapper });
    await waitFor(() => expect(result.current.data?.pages[0]?.items[0]?.author).toBe("分享者"));
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/project/list/1/json?cid=294&page_size=30");
    expect(result.current.hasNextPage).toBe(true);
  });

  it("公众号文章：id 进 queryKey，切 id 时重新请求", async () => {
    apiWanData.mockResolvedValue(articlePage([1], true));
    const { result, rerender } = renderHook(({ id }) => useWxArticles(id), {
      wrapper,
      initialProps: { id: 408 as number | null },
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/wxarticle/list/408/1/json?page_size=30");

    rerender({ id: 409 });
    await waitFor(() => expect(apiWanData).toHaveBeenCalledTimes(2));
    expect(apiWanData.mock.calls[1]?.[1]).toBe("/wxarticle/list/409/1/json?page_size=30");
  });
});

describe("useUser", () => {
  it("-1001 未登录 → null（不是错误）", async () => {
    apiWanGet.mockResolvedValue({ errorCode: -1001, errorMsg: "请先登录", data: null });
    const { result } = renderHook(() => useUser(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("成功：积分/等级/排名取 coinInfo", async () => {
    apiWanGet.mockResolvedValue({
      errorCode: 0,
      errorMsg: "",
      data: {
        userInfo: {
          id: 1,
          username: "wendell",
          nickname: "W",
          email: "",
          icon: "",
          coinCount: 999,
        },
        coinInfo: { coinCount: 120, level: 3, rank: 42, userId: 1, username: "wendell" },
      },
    });
    const { result } = renderHook(() => useUser(), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toMatchObject({ coinCount: 120, level: 3, rank: 42 }),
    );
  });

  it("没有 coinInfo → 积分取 userInfo.coinCount，等级/排名为 0", async () => {
    apiWanGet.mockResolvedValue({
      errorCode: 0,
      errorMsg: "",
      data: { userInfo: { id: 1, username: "u", nickname: "", email: "", icon: "", coinCount: 7 } },
    });
    const { result } = renderHook(() => useUser(), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toMatchObject({ coinCount: 7, level: 0, rank: 0 }),
    );
  });

  it("errorCode 为 0 但没有 userInfo → null", async () => {
    apiWanGet.mockResolvedValue({ errorCode: 0, errorMsg: "", data: {} });
    const { result } = renderHook(() => useUser(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("其它业务码 → business 错误", async () => {
    apiWanGet.mockResolvedValue({ errorCode: -1, errorMsg: "失败", data: null });
    const { result } = renderHook(() => useUser(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ kind: "business", code: -1 });
  });

  it("结构不符 → parse 错误", async () => {
    apiWanGet.mockResolvedValue({ errorCode: 0, errorMsg: "", data: { userInfo: { id: "x" } } });
    const { result } = renderHook(() => useUser(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ kind: "parse" });
  });
});

describe("登录 / 注册 / 登出", () => {
  it("登录成功 → 返回用户 DTO，并失效用户缓存", async () => {
    apiWanForm.mockResolvedValue({
      errorCode: 0,
      errorMsg: "",
      data: { id: 1, username: "u", nickname: "", email: "", icon: "", coinCount: 0 },
    });
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    // 上一个账号的「我的」页数据（积分 / 收藏 / 分享）必须随登录一起清掉
    queryClient.setQueryData([...MINE_QUERY_PREFIX, "coins"], { pages: [] });
    const { result } = renderHook(() => useLogin(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ username: "u", password: "p" });
    });
    expect(apiWanForm).toHaveBeenCalledWith("/user/login", { username: "u", password: "p" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["wan", "user"] });
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "coins"])).toBeUndefined();
  });

  it("登录失败 → business 错误 + toast 提示", async () => {
    apiWanForm.mockResolvedValue({ errorCode: -1, errorMsg: "账号密码不匹配", data: null });
    const { result } = renderHook(() => useLogin(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ username: "u", password: "bad" }).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ kind: "business", message: "账号密码不匹配" });
    expect(toastError).toHaveBeenCalled();
  });

  it("登录响应结构不符 → parse 错误", async () => {
    apiWanForm.mockResolvedValue({ errorCode: 0, errorMsg: "", data: { id: "x" } });
    const { result } = renderHook(() => useLogin(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ username: "u", password: "p" }).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ kind: "parse" });
  });

  it("注册成功 → 失效用户缓存（注册即登录）", async () => {
    apiWanForm.mockResolvedValue({
      errorCode: 0,
      errorMsg: "",
      data: { id: 2, username: "n", nickname: "", email: "", icon: "", coinCount: 0 },
    });
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    queryClient.setQueryData([...MINE_QUERY_PREFIX, "collect"], { pages: [] });
    const { result } = renderHook(() => useRegister(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ username: "n", password: "p", repassword: "p" });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["wan", "user"] });
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "collect"])).toBeUndefined();
    expect(apiWanForm).toHaveBeenCalledWith("/user/register", {
      username: "n",
      password: "p",
      repassword: "p",
    });
  });

  it("登出：无论成败都清掉用户与账号数据，并跳回「我的」", async () => {
    queryClient.setQueryData(["wan", "user"], { id: 1 });
    queryClient.setQueryData([...MINE_QUERY_PREFIX, "coins"], { pages: [] });
    queryClient.setQueryData([...MINE_QUERY_PREFIX, "shares"], { pages: [] });
    apiWan.mockResolvedValue({ errorCode: 0, errorMsg: "", data: null });
    const { result } = renderHook(() => useLogout(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(apiWan).toHaveBeenCalledWith("/user/logout/json", { method: "GET" });
    expect(queryClient.getQueryData(["wan", "user"])).toBeNull();
    // 账号数据绝不能留给下一个登录的人
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "coins"])).toBeUndefined();
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "shares"])).toBeUndefined();
    expect(push).toHaveBeenCalledWith("/mine");
    // 已在「我的」页时 push 同址不会重新取 RSC：显式刷新，让服务端按新会话重渲染
    expect(refresh).toHaveBeenCalled();

    queryClient.setQueryData([...MINE_QUERY_PREFIX, "collect"], { pages: [] });
    apiWan.mockRejectedValueOnce(new Error("network"));
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    expect(queryClient.getQueryData(["wan", "user"])).toBeNull();
    expect(queryClient.getQueryData([...MINE_QUERY_PREFIX, "collect"])).toBeUndefined();
  });
});
