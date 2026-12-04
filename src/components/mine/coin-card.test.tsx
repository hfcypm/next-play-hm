// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/zh";
import { actAsync, renderAsync } from "@/test-utils/render";
import type { CoinRankEntry, CoinRecord, PageData } from "@/lib/wan/models";

/*
 * 积分概览卡回归：
 * - RSC 预取（promise）在 Suspense 内流式接住：先骨架，到达后直接渲染且不经代理取数
 * - 近 7 日柱状图按 anchorMs 分日（SSR 与水合一致），合计与明细的符号文案
 * - 明细 / 排行榜两个互斥面板：展开 / 加载更多 / 封口；失败可重试；会话失效（-1001）整块收起
 * - 排行榜：我的排名置顶、自己那一行带「我」标记、默认只露 5 条
 */

const { apiWanData } = vi.hoisted(() => ({ apiWanData: vi.fn() }));
vi.mock("@/lib/wan/api-client", () => ({ apiWanData }));

const { CoinSection } = await import("./coin-card");

// 2026-12-03 10:00 +08:00
const ANCHOR = Date.UTC(2026, 11, 3, 2, 0, 0);
// 2026-12-02 11:00 +08:00
const YESTERDAY = Date.UTC(2026, 11, 2, 3, 0, 0);

function record(
  id: number,
  date: number,
  coinCount: number,
  reason = "签到",
  desc = "",
): CoinRecord {
  return { id, coinCount, date, desc, reason };
}

function page(items: CoinRecord[], over: boolean, total = items.length): PageData<CoinRecord> {
  return { items, over, total };
}

function dto(items: CoinRecord[], over: boolean) {
  return {
    curPage: 1,
    over,
    pageCount: 2,
    total: items.length,
    datas: items.map((item) => ({ ...item, type: 1, userId: 1, userName: "u" })),
  };
}

function rankEntry(rank: number): CoinRankEntry {
  return {
    userId: rank,
    username: `u${rank}`,
    nickname: `用户${rank}`,
    rank,
    coinCount: 10_000 - rank,
    level: 50 - rank,
  };
}

function rankPage(entries: CoinRankEntry[], over: boolean, total = entries.length) {
  return { items: entries, over, total };
}

function rankDto(entries: CoinRankEntry[], over: boolean) {
  return {
    curPage: 1,
    over,
    pageCount: 2,
    total: entries.length,
    datas: entries.map((entry) => ({ ...entry })),
  };
}

type RankPromise = Promise<PageData<CoinRankEntry> | null> | null;

let queryClient: QueryClient;

function coinUi(
  promise: Promise<PageData<CoinRecord> | null> | null,
  rank: RankPromise = null,
  me: { userId: number; rank: number } | null = null,
) {
  return (
    <NextIntlClientProvider locale="zh" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <CoinSection promise={promise} rank={rank} me={me} anchorMs={ANCHOR} />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

// 含 use(promise)：必须渲染进「被 await 的 act」，否则 Suspense 边界永远停在 fallback
function renderCoin(
  promise: Promise<PageData<CoinRecord> | null> | null,
  rank: RankPromise = null,
  me: { userId: number; rank: number } | null = null,
) {
  return renderAsync(coinUi(promise, rank, me));
}

function openRank() {
  return actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinRankExpand)));
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false } },
  });
  apiWanData.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("CoinSection", () => {
  it("预取在途 → 骨架；到达后直接渲染，不经代理取数", async () => {
    let resolve: (value: PageData<CoinRecord> | null) => void = () => undefined;
    const promise = new Promise<PageData<CoinRecord> | null>((done) => {
      resolve = done;
    });
    await renderCoin(promise);
    expect(screen.getByTestId("coin-card-skeleton")).toBeTruthy();

    await act(async () => {
      resolve(page([record(1, ANCHOR, 10)], true));
      await promise;
    });
    expect(screen.getByText(messages.mine.coinTitle)).toBeTruthy();
    expect(screen.queryByTestId("coin-card-skeleton")).toBeNull();
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("预取为 null（失败 / 超时）：照常经代理取数", async () => {
    apiWanData.mockResolvedValue(dto([record(1, ANCHOR, 10)], true));
    await renderCoin(Promise.resolve(null));
    await screen.findByText(messages.mine.coinTitle);
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/coin/list/1/json");
    expect(apiWanData.mock.calls[0]?.[2]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("无预取（未发起）：先骨架，再经代理取数", async () => {
    apiWanData.mockResolvedValue(dto([record(1, ANCHOR, 10)], true));
    await renderCoin(null);
    expect(screen.getByTestId("coin-card-skeleton")).toBeTruthy();
    await screen.findByText(messages.mine.coinTitle);
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/coin/list/1/json");
  });

  it("近 7 日柱状图 + 近 7 天合计（按 anchorMs 分日）", async () => {
    await renderCoin(Promise.resolve(page([record(1, ANCHOR, 10), record(2, YESTERDAY, 5)], true)));
    await screen.findByText(messages.mine.coinTitle);

    expect(screen.getByText("近 7 天 +15")).toBeTruthy();
    const chart = screen.getByRole("img");
    expect(chart.getAttribute("aria-label")).toBe(
      "11-27 0，11-28 0，11-29 0，11-30 0，12-01 0，12-02 +5，12-03 +10",
    );
    // 7 根柱子：每根都是带内联高度的 div
    expect(chart.querySelectorAll("div[style]")).toHaveLength(7);
  });

  it("无记录：图全为 0，展开后提示暂无记录", async () => {
    await renderCoin(Promise.resolve(page([], true)));
    await screen.findByText(messages.mine.coinTitle);
    expect(screen.getByText(messages.mine.coinWeekEmpty)).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "11-27 0，11-28 0，11-29 0，11-30 0，12-01 0，12-02 0，12-03 0",
    );

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinDetailExpand)));
    expect(screen.getByText(messages.mine.coinEmpty)).toBeTruthy();
  });

  it("展开明细：逐条列出；加载更多；到底封口", async () => {
    apiWanData.mockResolvedValueOnce(dto([record(3, YESTERDAY, 20, "分享文章")], true));
    await renderCoin(
      Promise.resolve(page([record(1, ANCHOR, 10, "签到", "连续 7 天奖励")], false, 25)),
    );
    await screen.findByText(messages.mine.coinTitle);
    // 未展开时不渲染明细
    expect(screen.queryByText("签到")).toBeNull();

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinDetailExpand)));
    expect(screen.getByText("签到")).toBeTruthy();
    // desc 带了 reason 之外的信息 → 作为副标题展示
    expect(screen.getByText("连续 7 天奖励")).toBeTruthy();
    expect(screen.getByText("+10")).toBeTruthy();
    expect(screen.getByText("12-03 10:00")).toBeTruthy();
    expect(screen.getByText(messages.mine.coinDetailCollapse)).toBeTruthy();

    fireEvent.click(screen.getByText(messages.mine.loadMore));
    await waitFor(() => expect(screen.getByText("分享文章")).toBeTruthy());
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/coin/list/2/json");
    await waitFor(() => expect(screen.getByText(messages.list.noMore)).toBeTruthy());
    expect(screen.queryByText(messages.mine.loadMore)).toBeNull();
  });

  it("明细是预览式：默认 5 条；先露完已加载的，再取下一页", async () => {
    const first = Array.from({ length: 7 }, (_, index) =>
      record(index + 1, ANCHOR, 10, `签到 ${index + 1}`),
    );
    apiWanData.mockResolvedValueOnce(dto([record(8, YESTERDAY, 20, "分享文章")], true));
    await renderCoin(Promise.resolve(page(first, false, 40)));
    await screen.findByText(messages.mine.coinTitle);
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinDetailExpand)));

    expect(screen.getAllByText(/^签到 \d$/)).toHaveLength(5);
    expect(screen.queryByText("签到 6")).toBeNull();

    // 第一次点击：已加载的还没露完 → 只多露 5 条，不发请求
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    expect(screen.getAllByText(/^签到 \d$/)).toHaveLength(7);
    expect(screen.queryByText("分享文章")).toBeNull();
    expect(apiWanData).not.toHaveBeenCalled();

    // 第二次点击：已露完 → 才去取下一页
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    await waitFor(() => expect(screen.getByText("分享文章")).toBeTruthy());
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/lg/coin/list/2/json");
    await waitFor(() => expect(screen.getByText(messages.list.noMore)).toBeTruthy());
  });

  it("明细：reason 为空回落「积分变动」；desc 只是复述 reason 时不重复显示", async () => {
    await renderCoin(
      Promise.resolve(
        page(
          [
            record(1, ANCHOR, -3, "", "系统调整"),
            record(2, YESTERDAY, 5, "签到", "2026-12-02 11:00 签到 , 积分：+5"),
            record(3, YESTERDAY, 8, "收藏文章", ""),
          ],
          true,
        ),
      ),
    );
    await screen.findByText(messages.mine.coinTitle);
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinDetailExpand)));

    // reason 为空：标题回落，desc 是唯一信息 → 展示
    expect(screen.getByText(messages.mine.coinUnknownReason)).toBeTruthy();
    expect(screen.getByText("系统调整")).toBeTruthy();
    expect(screen.getByText("-3")).toBeTruthy();
    // desc 含 reason（上游的「时间 + reason + 积分」复述）→ 不再重复一行
    expect(screen.getAllByText("签到")).toHaveLength(1);
    expect(screen.queryByText(/积分：\+5/)).toBeNull();
    // desc 为空 → 只有标题
    expect(screen.getByText("收藏文章")).toBeTruthy();
  });

  it("失败 → 可重试的错误卡；重试成功", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanData
      .mockRejectedValueOnce(new WanError("timeout", -1, "请求超时"))
      .mockResolvedValueOnce(dto([record(1, ANCHOR, 10)], true));
    await renderCoin(null);

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("alert").textContent).toContain("超时");

    fireEvent.click(screen.getByText(messages.common.retry));
    await screen.findByText(messages.mine.coinTitle);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("会话失效（-1001）→ 整块收起，不给「重试」", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanData.mockRejectedValue(new WanError("business", -1001, "请先登录"));
    const { container } = await renderCoin(null);

    await waitFor(() => expect(apiWanData).toHaveBeenCalled());
    await waitFor(() => expect(container.textContent).toBe(""));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByTestId("coin-card-skeleton")).toBeNull();
  });
});

describe("积分排行榜", () => {
  const coins = () => Promise.resolve(page([record(1, ANCHOR, 10)], true));

  it("未展开时不渲染；展开后 RSC 预取直出前 5 名，我的排名置顶、自己那行带「我」", async () => {
    const entries = Array.from({ length: 7 }, (_, index) => rankEntry(index + 1));
    await renderCoin(coins(), Promise.resolve(rankPage(entries, false, 18228)), {
      userId: 3,
      rank: 356,
    });
    await screen.findByText(messages.mine.coinTitle);
    expect(screen.queryByText("用户1")).toBeNull();

    await openRank();
    expect(screen.getAllByText(/^用户\d$/)).toHaveLength(5);
    expect(screen.queryByText("用户6")).toBeNull();
    expect(screen.getByText(messages.mine.coinRankMine.replace("{rank}", "356"))).toBeTruthy();
    expect(screen.getByText(messages.mine.coinRankMe)).toBeTruthy();
    expect(screen.getByText(messages.mine.coinRankDailyNote)).toBeTruthy();
    expect(screen.getByText(messages.mine.coinRankCollapse)).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();

    // 已加载的 7 条够放 → 只多露 5 条，不取下一页
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    expect(screen.getAllByText(/^用户\d$/)).toHaveLength(7);
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("已露完且还有下一页：「加载更多」才去取下一页", async () => {
    const entries = Array.from({ length: 5 }, (_, index) => rankEntry(index + 1));
    apiWanData.mockResolvedValueOnce(rankDto([rankEntry(6), rankEntry(7)], true));
    await renderCoin(coins(), Promise.resolve(rankPage(entries, false, 18228)));

    await openRank();
    expect(screen.getAllByText(/^用户\d$/)).toHaveLength(5);
    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.loadMore)));
    await waitFor(() => expect(screen.getByText("用户7")).toBeTruthy());
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/coin/rank/2/json");
    await waitFor(() => expect(screen.getByText(messages.list.noMore)).toBeTruthy());
  });

  it("没有登录用户信息：不显示「我的排名」，也没有「我」标记", async () => {
    await renderCoin(coins(), Promise.resolve(rankPage([rankEntry(1)], true)));
    await openRank();
    expect(screen.getByText("用户1")).toBeTruthy();
    expect(screen.queryByText(messages.mine.coinRankMine.replace("{rank}", "0"))).toBeNull();
    expect(screen.queryByText(messages.mine.coinRankMe)).toBeNull();
  });

  it("无预取（未发起）：展开后经代理取数", async () => {
    apiWanData.mockResolvedValueOnce(rankDto([rankEntry(1)], true));
    await renderCoin(coins());

    await openRank();
    await screen.findByText("用户1");
    expect(apiWanData.mock.calls[0]?.[1]).toBe("/coin/rank/1/json");
  });

  it("失败 → 可重试；重试成功", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanData
      .mockRejectedValueOnce(new WanError("timeout", -1, "请求超时"))
      .mockResolvedValueOnce(rankDto([rankEntry(1)], true));
    await renderCoin(coins());

    await openRank();
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("alert").textContent).toContain("超时");

    await actAsync(() => fireEvent.click(screen.getByText(messages.common.retry)));
    await screen.findByText("用户1");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("空列表 → 空态文案", async () => {
    await renderCoin(coins(), Promise.resolve(rankPage([], true)));
    await openRank();
    expect(screen.getByText(messages.mine.coinRankEmpty)).toBeTruthy();
  });

  it("两个面板互斥：展开排行榜时明细收起，再点一次收起排行榜", async () => {
    await renderCoin(coins(), Promise.resolve(rankPage([rankEntry(1)], true)));
    await screen.findByText(messages.mine.coinTitle);

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinDetailExpand)));
    expect(screen.getByText("签到")).toBeTruthy();
    expect(screen.queryByText("用户1")).toBeNull();

    await openRank();
    expect(screen.queryByText("签到")).toBeNull();
    expect(screen.getByText("用户1")).toBeTruthy();
    expect(screen.getByText(messages.mine.coinDetailExpand)).toBeTruthy();

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinRankCollapse)));
    expect(screen.queryByText("用户1")).toBeNull();
  });
});
