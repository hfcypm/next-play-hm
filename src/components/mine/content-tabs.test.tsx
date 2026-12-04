// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/zh";
import { clearVisits, recordVisit } from "@/lib/history";
import type { Article, CollectArticle, PageData } from "@/lib/wan/models";
import { actAsync, renderAsync } from "@/test-utils/render";

/*
 * 「我的」页内容卡回归：
 * - 未登录：只给「登录后同步」引导，绝不白发注定 -1001 的请求；足迹 Tab 不需要登录
 * - 收藏 / 我的分享：RSC 预取直出（不发请求），无预取 / 预取失败时经代理取数；
 *   会话失效给登录引导，普通失败可重试，刷新失败保留旧列表
 * - 面板是仪表盘预览：默认只露 5 条，「加载更多」每次再放 5 条（不够才取下一页）
 * - 收藏管理：关键词只筛已加载的条目；取消收藏要二次确认，成功后重新拉取
 * - 分享管理：删除要二次确认；新增分享校验标题与 http(s) 链接
 * - 足迹：本地记录（标题 / 来源 / 时间），单条删除与二次确认清空
 */

const { apiWanData, apiWanForm } = vi.hoisted(() => ({
  apiWanData: vi.fn(),
  apiWanForm: vi.fn(),
}));
vi.mock("@/lib/wan/api-client", () => ({ apiWanData, apiWanForm }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn(), back: vi.fn() }),
}));

const { MineContentCard } = await import("./content-tabs");

function article(id: number, title = `标题${id}`): Article {
  return {
    id,
    title,
    author: "作者",
    chapter: "体系/二级",
    time: "2026-01-01",
    desc: "",
    link: `https://a.com/${id}`,
  };
}

function collect(id: number, title = `标题${id}`): CollectArticle {
  return { ...article(id, title), originId: 1000 + id };
}

function page<T extends Article>(items: T[], over: boolean, total = items.length): PageData<T> {
  return { items, over, total };
}

function dto(items: Article[], over: boolean) {
  return {
    curPage: 1,
    over,
    pageCount: 2,
    total: items.length,
    datas: items.map((item) => ({
      id: item.id,
      title: item.title,
      author: item.author,
      shareUser: "",
      superChapterName: "体系",
      chapterName: "二级",
      niceDate: item.time,
      desc: "",
      link: item.link,
      originId: 1000 + item.id,
    })),
  };
}

let queryClient: QueryClient;

// 面板含 use(promise)：必须渲染进「被 await 的 act」，否则 Suspense 边界永远停在 fallback
function renderTabs({
  authed = true,
  collect = null,
  shares = null,
}: {
  authed?: boolean;
  collect?: Promise<PageData<CollectArticle> | null> | null;
  shares?: Promise<PageData<Article> | null> | null;
} = {}) {
  return renderAsync(
    <NextIntlClientProvider locale="zh" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <MineContentCard authed={authed} collect={collect} shares={shares} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function switchTab(name: string) {
  return actAsync(() => fireEvent.click(screen.getByRole("tab", { name })));
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false } },
  });
  apiWanData.mockReset();
  apiWanForm.mockReset();
  push.mockReset();
  vi.mocked(toast.success).mockReset();
  vi.mocked(toast.error).mockReset();
  window.localStorage.clear();
  clearVisits();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("未登录", () => {
  it("只给「登录后同步」引导，不发任何账号请求；足迹仍可用", async () => {
    await renderTabs({ authed: false });
    expect(screen.getByText(messages.mine.syncHint)).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText(messages.mine.goLogin));
    expect(push).toHaveBeenCalledWith("/login");

    await switchTab(messages.mine.tabHistory);
    expect(screen.getByText(messages.mine.historyEmpty)).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();
  });
});

describe("收藏 / 我的分享", () => {
  it("收藏：RSC 预取直出列表与总数，点击进详情", async () => {
    await renderTabs({ collect: Promise.resolve(page([collect(1), collect(2)], true)) });
    expect(screen.getByText("标题1")).toBeTruthy();
    expect(screen.getByText("标题2")).toBeTruthy();
    expect(screen.getByText(messages.mine.articleTotal.replace("{count}", "2"))).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("标题1"));
    expect(push).toHaveBeenCalledWith(
      "/article/web?url=https%3A%2F%2Fa.com%2F1&title=%E6%A0%87%E9%A2%981",
    );
  });

  it("切换 Tab：我的分享用各自的预取数据，面板按需挂载", async () => {
    await renderTabs({
      collect: Promise.resolve(page([collect(1, "收藏的文章")], true)),
      shares: Promise.resolve(page([article(2, "分享的文章")], true)),
    });
    expect(screen.getByText("收藏的文章")).toBeTruthy();
    expect(screen.queryByText("分享的文章")).toBeNull();
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("mine-tab-collect");

    await switchTab(messages.mine.tabShares);
    expect(screen.getByText("分享的文章")).toBeTruthy();
    expect(screen.queryByText("收藏的文章")).toBeNull();
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("mine-tab-shares");
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("预取为 null（失败 / 超时）：经代理取数", async () => {
    apiWanData.mockResolvedValue(dto([article(1)], true));
    await renderTabs({ collect: Promise.resolve(null) });
    await screen.findByText("标题1");
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/collect/list/0/json?page_size=30");
  });

  it("无预取（未发起）：经代理取数", async () => {
    apiWanData.mockResolvedValue(dto([article(1)], true));
    await renderTabs();
    await screen.findByText("标题1");
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/collect/list/0/json?page_size=30");
  });

  it("预览只露 5 条：「加载更多」每次再放 5 条，已加载的不够时才取下一页", async () => {
    const items = Array.from({ length: 7 }, (_, index) => collect(index + 1));
    apiWanData.mockResolvedValueOnce(dto([article(8), article(9)], true));
    await renderTabs({ collect: Promise.resolve(page(items, false, 31)) });

    expect(screen.getAllByText(/^标题\d+$/)).toHaveLength(5);
    expect(screen.queryByText("标题6")).toBeNull();
    expect(screen.getByText(messages.mine.articleTotal.replace("{count}", "31"))).toBeTruthy();

    // 第一次：已加载的 7 条够放 → 不取下一页
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    expect(screen.getAllByText(/^标题\d+$/)).toHaveLength(7);
    expect(apiWanData).not.toHaveBeenCalled();

    // 第二次：已加载的不够 → 取下一页；到底后不再显示「加载更多」
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    await waitFor(() => expect(screen.getByText("标题9")).toBeTruthy());
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/collect/list/1/json?page_size=30");
    expect(screen.getAllByText(/^标题\d+$/)).toHaveLength(9);
    await waitFor(() => expect(screen.getByText(messages.list.noMore)).toBeTruthy());
    expect(screen.queryByText(messages.mine.loadMore)).toBeNull();
  });

  it("不足 5 条且没有下一页：直接显示「已经到底了」", async () => {
    await renderTabs({ collect: Promise.resolve(page([collect(1), collect(2)], true)) });
    expect(screen.getAllByText(/^标题\d+$/)).toHaveLength(2);
    expect(screen.getByText(messages.list.noMore)).toBeTruthy();
    expect(screen.queryByText(messages.mine.loadMore)).toBeNull();
  });

  it("会话失效（-1001）→ 登录引导，而不是「重试」", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanData.mockRejectedValue(new WanError("business", -1001, "请先登录"));
    await renderTabs();

    await waitFor(() => expect(screen.getByText(messages.mine.syncHint)).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("失败 → 可重试；重试成功", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanData
      .mockRejectedValueOnce(new WanError("timeout", -1, "请求超时"))
      .mockResolvedValueOnce(dto([article(1)], true));
    await renderTabs();

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("alert").textContent).toContain("超时");

    await actAsync(() => fireEvent.click(screen.getByText(messages.common.retry)));
    await screen.findByText("标题1");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("已有数据时刷新失败：保留列表 + 可重试提示", async () => {
    const { WanError } = await import("@/lib/wan/error");
    await renderTabs({ collect: Promise.resolve(page([collect(1)], true)) });
    apiWanData.mockRejectedValue(new WanError("network", -1, "网络"));

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["wan", "mine", "collect"] });
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByText("标题1")).toBeTruthy();
  });

  it("空列表 → 各自的空态文案", async () => {
    await renderTabs({
      collect: Promise.resolve(page([], true)),
      shares: Promise.resolve(page([], true)),
    });
    expect(screen.getByText(messages.mine.collectEmpty)).toBeTruthy();
    await switchTab(messages.mine.tabShares);
    expect(screen.getByText(messages.mine.sharesEmpty)).toBeTruthy();
  });
});

describe("收藏管理", () => {
  it("关键词只过滤已加载的条目（标题 / 作者 / 章节，不区分大小写），清空后恢复", async () => {
    await renderTabs({
      collect: Promise.resolve(
        page(
          [collect(1, "Kotlin 协程入门"), collect(2, "Compose 动画"), collect(3, "Flutter 渲染")],
          true,
          3,
        ),
      ),
    });
    const input = screen.getByLabelText(messages.mine.collectFilterPlaceholder);

    await actAsync(() => fireEvent.change(input, { target: { value: "compose" } }));
    expect(screen.getByText("Compose 动画")).toBeTruthy();
    expect(screen.queryByText("Kotlin 协程入门")).toBeNull();
    expect(
      screen.getByText(
        messages.mine.collectFilterResult.replace("{count}", "1").replace("{loaded}", "3"),
      ),
    ).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();

    // 作者 / 章节也能命中
    await actAsync(() => fireEvent.change(input, { target: { value: "作者" } }));
    expect(screen.getAllByRole("button", { name: messages.mine.uncollect })).toHaveLength(3);

    // 没有命中：空态文案 + 仍可清空
    await actAsync(() => fireEvent.change(input, { target: { value: "zzz" } }));
    expect(screen.getByText(messages.mine.collectFilterEmpty)).toBeTruthy();
    await actAsync(() =>
      fireEvent.click(screen.getByRole("button", { name: messages.mine.collectFilterClear })),
    );
    expect(screen.getByText("Kotlin 协程入门")).toBeTruthy();
    expect(screen.getByText(messages.mine.articleTotal.replace("{count}", "3"))).toBeTruthy();
  });

  it("取消收藏：二次确认后按 id + originId 提交表单，成功提示并重新拉取列表", async () => {
    apiWanForm.mockResolvedValue({ errorCode: 0, errorMsg: "", data: null });
    apiWanData.mockResolvedValue(dto([], true));
    await renderTabs({ collect: Promise.resolve(page([collect(1)], true)) });

    await actAsync(() =>
      fireEvent.click(screen.getByRole("button", { name: messages.mine.uncollect })),
    );
    expect(screen.getByText(messages.mine.uncollectConfirm)).toBeTruthy();
    // 取消：什么都不做
    await actAsync(() => fireEvent.click(screen.getByText(messages.common.cancel)));
    expect(apiWanForm).not.toHaveBeenCalled();
    expect(screen.queryByText(messages.mine.uncollectConfirm)).toBeNull();

    // 确认：提交表单 → 失效列表 → 重新拉取（服务端已删 → 空态）
    await actAsync(() =>
      fireEvent.click(screen.getByRole("button", { name: messages.mine.uncollect })),
    );
    await actAsync(() => fireEvent.click(screen.getByText(messages.common.confirm)));
    await waitFor(() =>
      expect(apiWanForm).toHaveBeenCalledWith("/lg/uncollect/1/json", { originId: "1001" }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(messages.mine.uncollectSuccess));
    await waitFor(() =>
      expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/collect/list/0/json?page_size=30"),
    );
    await waitFor(() => expect(screen.getByText(messages.mine.collectEmpty)).toBeTruthy());
  });

  it("取消收藏失败：toast 提示业务错误，列表保留", async () => {
    apiWanForm.mockResolvedValue({ errorCode: -1, errorMsg: "取消收藏失败", data: null });
    await renderTabs({ collect: Promise.resolve(page([collect(1)], true)) });

    await actAsync(() =>
      fireEvent.click(screen.getByRole("button", { name: messages.mine.uncollect })),
    );
    await actAsync(() => fireEvent.click(screen.getByText(messages.common.confirm)));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("取消收藏失败"));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByText("标题1")).toBeTruthy();
  });
});

describe("分享管理", () => {
  const emptyShares = () => Promise.resolve(page<Article>([], true));

  it("删除分享：二次确认后提交，成功提示并重新拉取", async () => {
    apiWanForm.mockResolvedValue({ errorCode: 0, errorMsg: "", data: null });
    apiWanData.mockResolvedValue({ shareArticles: dto([], true) });
    await renderTabs({
      collect: Promise.resolve(page([], true)),
      shares: Promise.resolve(page([article(5, "我的分享")], true)),
    });
    await switchTab(messages.mine.tabShares);

    await actAsync(() =>
      fireEvent.click(screen.getByRole("button", { name: messages.mine.shareDelete })),
    );
    expect(screen.getByText(messages.mine.shareDeleteConfirm)).toBeTruthy();
    await actAsync(() => fireEvent.click(screen.getByText(messages.common.confirm)));

    await waitFor(() =>
      expect(apiWanForm).toHaveBeenCalledWith("/lg/user_article/delete/5/json", {}),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.mine.shareDeleteSuccess),
    );
    await waitFor(() => expect(screen.getByText(messages.mine.sharesEmpty)).toBeTruthy());
  });

  it("新增分享：校验标题与 http(s) 链接；提交成功后关闭对话框并重新拉取", async () => {
    apiWanForm.mockResolvedValue({ errorCode: 0, errorMsg: "", data: null });
    apiWanData.mockResolvedValue({ shareArticles: dto([article(9, "新分享")], true) });
    await renderTabs({ collect: Promise.resolve(page([], true)), shares: emptyShares() });
    await switchTab(messages.mine.tabShares);

    // 空列表也有「新增分享」入口
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.shareAdd)));
    const form = screen.getByRole("dialog").querySelector("form") as HTMLFormElement;

    // 空表单：两条校验错误，不发请求
    await actAsync(() => fireEvent.submit(form));
    expect(screen.getByText(messages.mine.shareTitleRequired)).toBeTruthy();
    expect(screen.getByText(messages.mine.shareLinkInvalid)).toBeTruthy();
    expect(apiWanForm).not.toHaveBeenCalled();

    // 非 http(s) 链接：只有链接报错
    fireEvent.change(screen.getByLabelText(messages.mine.shareTitleLabel), {
      target: { value: "  新文章  " },
    });
    fireEvent.change(screen.getByLabelText(messages.mine.shareLinkLabel), {
      target: { value: "javascript:alert(1)" },
    });
    await actAsync(() => fireEvent.submit(form));
    expect(screen.queryByText(messages.mine.shareTitleRequired)).toBeNull();
    expect(screen.getByText(messages.mine.shareLinkInvalid)).toBeTruthy();
    expect(apiWanForm).not.toHaveBeenCalled();

    // 合法链接：标题去首尾空白、链接规范化后提交
    fireEvent.change(screen.getByLabelText(messages.mine.shareLinkLabel), {
      target: { value: " https://juejin.cn/post/1 " },
    });
    await actAsync(() => fireEvent.submit(form));
    await waitFor(() =>
      expect(apiWanForm).toHaveBeenCalledWith("/lg/user_article/add/json", {
        title: "新文章",
        link: "https://juejin.cn/post/1",
      }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(messages.mine.shareAddSuccess));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByText("新分享")).toBeTruthy());
  });

  it("新增分享失败：toast 提示，对话框保留以便重试", async () => {
    apiWanForm.mockResolvedValue({ errorCode: -1, errorMsg: "分享失败", data: null });
    await renderTabs({ collect: Promise.resolve(page([], true)), shares: emptyShares() });
    await switchTab(messages.mine.tabShares);

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.shareAdd)));
    fireEvent.change(screen.getByLabelText(messages.mine.shareTitleLabel), {
      target: { value: "新文章" },
    });
    fireEvent.change(screen.getByLabelText(messages.mine.shareLinkLabel), {
      target: { value: "https://a.com/1" },
    });
    await actAsync(() =>
      fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement),
    );

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("分享失败"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("足迹", () => {
  it("列出本地记录（标题 / 来源 / 时间），点击进详情，可单条删除", async () => {
    recordVisit("https://mp.weixin.qq.com/s/a", "微信文章");
    recordVisit("https://juejin.cn/post/1", "掘金文章");
    await renderTabs();
    await switchTab(messages.mine.tabHistory);

    expect(screen.getByText("掘金文章")).toBeTruthy();
    expect(screen.getByText("微信文章")).toBeTruthy();
    expect(screen.getByText("mp.weixin.qq.com")).toBeTruthy();
    expect(screen.getByText("juejin.cn")).toBeTruthy();
    expect(screen.getByText(messages.mine.historyTotal.replace("{count}", "2"))).toBeTruthy();

    fireEvent.click(screen.getByText("掘金文章"));
    expect(push).toHaveBeenCalledWith(
      "/article/web?url=https%3A%2F%2Fjuejin.cn%2Fpost%2F1&title=%E6%8E%98%E9%87%91%E6%96%87%E7%AB%A0",
    );

    const removeButtons = screen.getAllByRole("button", { name: messages.mine.historyRemove });
    expect(removeButtons).toHaveLength(2);
    await actAsync(() => fireEvent.click(removeButtons[0] as HTMLElement));
    expect(screen.queryByText("掘金文章")).toBeNull();
    expect(screen.getByText("微信文章")).toBeTruthy();
    expect(screen.getByText(messages.mine.historyTotal.replace("{count}", "1"))).toBeTruthy();
  });

  it("清空需二次确认", async () => {
    recordVisit("https://a.com/1", "文章");
    await renderTabs();
    await switchTab(messages.mine.tabHistory);

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.historyClear)));
    expect(screen.getByText(messages.mine.historyClearConfirm)).toBeTruthy();

    await actAsync(() => fireEvent.click(screen.getByText(messages.common.confirm)));
    expect(screen.getByText(messages.mine.historyEmpty)).toBeTruthy();
    expect(window.localStorage.getItem("playhm:history")).toBeNull();
  });

  it("无记录 → 空态文案", async () => {
    await renderTabs();
    await switchTab(messages.mine.tabHistory);
    expect(screen.getByText(messages.mine.historyEmpty)).toBeTruthy();
    expect(screen.queryByText(messages.mine.historyClear)).toBeNull();
  });

  it("超过 5 条：只露 5 条，「加载更多」再放 5 条（纯本地，不发请求）", async () => {
    for (let i = 1; i <= 7; i += 1) {
      recordVisit(`https://a.com/${i}`, `文章${i}`);
    }
    // 足迹不依赖登录：未登录时也没有任何账号请求
    await renderTabs({ authed: false });
    await switchTab(messages.mine.tabHistory);

    expect(screen.getAllByRole("button", { name: messages.mine.historyRemove })).toHaveLength(5);
    expect(screen.getByText(messages.mine.historyTotal.replace("{count}", "7"))).toBeTruthy();

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    expect(screen.getAllByRole("button", { name: messages.mine.historyRemove })).toHaveLength(7);
    expect(screen.getByText(messages.list.noMore)).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();
  });
});
