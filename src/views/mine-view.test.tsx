// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/zh";
import { clearVisits } from "@/lib/history";
import { actAsync, renderAsync } from "@/test-utils/render";

/*
 * 「我的」页回归：
 * - 登录态四态：加载中 → 骨架；未登录 / 已登录 / 失败各自正确
 *   （上一版把「加载中」与「失败」都画成「未登录」，已登录用户会看到闪烁）
 * - 账号数据区块（积分概览 / 收藏 / 分享）的显隐：
 *   服务端见过会话（hasSession）就用 RSC 预取直出；客户端一旦确认未登录就整块收起
 * - 积分排行榜：未预取时展开经代理取数，自己那一行带「我」标记
 * - 阅读统计：有本地足迹才出现（纯客户端，不依赖登录）
 */

const { apiWanGet, apiWan, apiWanData } = vi.hoisted(() => ({
  apiWanGet: vi.fn(),
  apiWan: vi.fn(),
  apiWanData: vi.fn(),
}));
vi.mock("@/lib/wan/api-client", () => ({
  apiWanGet,
  apiWan,
  apiWanData,
  apiWanForm: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "system", setTheme: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/app/actions/settings", () => ({
  setAppLanguage: vi.fn(async () => undefined),
}));

const { SkinProvider } = await import("@/components/skin/skin-provider");
const { MineView } = await import("./mine-view");

// 2026-12-03 10:00 +08:00
const ANCHOR = Date.UTC(2026, 11, 3, 2, 0, 0);

const userInfo = {
  errorCode: 0,
  errorMsg: "",
  data: {
    userInfo: {
      id: 1,
      username: "wendell",
      nickname: "Wendell",
      email: "",
      icon: "",
      coinCount: 0,
    },
    coinInfo: { coinCount: 120, level: 3, rank: 42, userId: 1, username: "wendell" },
  },
};

const notLoggedIn = { errorCode: -1001, errorMsg: "请先登录", data: null };

const coinPage = {
  items: [{ id: 1, coinCount: 10, date: ANCHOR, desc: "", reason: "签到" }],
  over: true,
  total: 1,
};

const collectPage = {
  items: [
    {
      id: 1,
      title: "收藏的文章",
      author: "作者",
      chapter: "体系/二级",
      time: "2026-01-01",
      desc: "",
      link: "https://a.com/1",
      originId: 1001,
    },
  ],
  over: true,
  total: 1,
};

const rankPage = {
  items: [
    { userId: 1, username: "wendell", nickname: "Wendell", rank: 42, coinCount: 120, level: 3 },
  ],
  over: true,
  total: 1,
};

function articleDto() {
  return {
    curPage: 1,
    over: true,
    pageCount: 1,
    total: 1,
    datas: [
      {
        id: 1,
        title: "收藏的文章",
        author: "作者",
        shareUser: "",
        superChapterName: "体系",
        chapterName: "二级",
        niceDate: "2026-01-01",
        desc: "",
        link: "https://a.com/1",
      },
    ],
  };
}

function coinDto() {
  return {
    curPage: 1,
    over: true,
    pageCount: 1,
    total: 1,
    datas: [{ id: 1, coinCount: 10, date: ANCHOR, desc: "", reason: "签到", type: 1 }],
  };
}

function rankDto() {
  return {
    curPage: 1,
    over: true,
    pageCount: 1,
    total: 1,
    datas: [
      { userId: 1, username: "wendell", nickname: "Wendell", rank: 42, coinCount: 120, level: 3 },
    ],
  };
}

/** 账号数据（积分 / 收藏 / 分享）经代理取数：按路径分派 */
function mockAccountData() {
  apiWanData.mockImplementation(async (_schema: unknown, path: string) => {
    if (path.startsWith("/lg/coin/list/")) return coinDto();
    if (path.startsWith("/lg/collect/list/")) return articleDto();
    if (path.startsWith("/user/lg/private_articles/")) return { shareArticles: articleDto() };
    if (path.startsWith("/coin/rank/")) return rankDto();
    throw new Error(`unexpected path ${path}`);
  });
}

type MineProps = {
  hasSession?: boolean;
  coins?: Promise<typeof coinPage | null> | null;
  rank?: Promise<typeof rankPage | null> | null;
  collect?: Promise<typeof collectPage | null> | null;
  shares?: Promise<typeof collectPage | null> | null;
};

// 含 use(promise)：必须渲染进「被 await 的 act」，否则 Suspense 边界永远停在 fallback
function renderMine(props: MineProps = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false } },
  });
  return renderAsync(
    <NextIntlClientProvider locale="zh" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <SkinProvider initialSkin="none">
          <MineView
            languageMode="system"
            hasSession={props.hasSession ?? false}
            coins={props.coins ?? null}
            rank={props.rank ?? null}
            collect={props.collect ?? null}
            shares={props.shares ?? null}
            anchorMs={ANCHOR}
          />
        </SkinProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  apiWanGet.mockReset();
  apiWan.mockReset();
  apiWanData.mockReset();
  document.cookie = "app_skin=; Max-Age=0; path=/";
  window.localStorage.clear();
  clearVisits();
});

afterEach(() => {
  cleanup();
});

describe("MineView 登录态", () => {
  it("加载中：显示骨架，不显示「未登录」", async () => {
    apiWanGet.mockReturnValue(new Promise(() => undefined));
    await renderMine();
    expect(screen.getByTestId("user-card-skeleton")).toBeTruthy();
    expect(screen.queryByText(messages.mine.notLoggedIn)).toBeNull();
    expect(screen.queryByText(messages.mine.logout)).toBeNull();
  });

  it("未登录（-1001 → null）：显示未登录卡与去登录按钮", async () => {
    apiWanGet.mockResolvedValue(notLoggedIn);
    await renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.notLoggedIn)).toBeTruthy());
    // 用户卡与内容卡（登录引导）各有一个「去登录」
    expect(screen.getAllByText(messages.mine.goLogin)).toHaveLength(2);
    expect(screen.queryByTestId("user-card-skeleton")).toBeNull();
  });

  it("去登录按钮：手机端整宽，宽屏收成胶囊（不被拉成横贯整卡的长条）", async () => {
    apiWanGet.mockResolvedValue(notLoggedIn);
    await renderMine();
    // 先等登录态落定（否则内容卡的「去登录」会先出现），用户卡与内容卡各有一个；用户卡在前
    await screen.findByText(messages.mine.notLoggedIn);
    const buttons = screen.getAllByRole("button", { name: messages.mine.goLogin });
    expect(buttons).toHaveLength(2);
    const button = buttons[0] as HTMLElement;
    // 布局契约（Tailwind 类名即规格）：w-full 只在手机端生效，sm 起按内容宽度 + 最小宽度
    expect(button.className).toContain("w-full");
    expect(button.className).toContain("sm:w-auto");
    expect(button.className).toContain("sm:min-w-40");
  });

  it("已登录：显示昵称与积分 / 等级 / 排名，以及退出入口", async () => {
    apiWanGet.mockResolvedValue(userInfo);
    mockAccountData();
    await renderMine();
    await waitFor(() => expect(screen.getByText("Wendell")).toBeTruthy());
    expect(screen.getByText("wendell")).toBeTruthy();
    expect(screen.getByText("120")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("42")).toBeTruthy();
    expect(screen.getByText(messages.mine.logout)).toBeTruthy();
  });

  it("查询失败：显示可重试的错误条，而不是「未登录」", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanGet.mockRejectedValueOnce(new WanError("timeout", -1, "请求超时"));
    await renderMine();

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("alert").textContent).toContain("超时");
    expect(screen.queryByText(messages.mine.notLoggedIn)).toBeNull();

    apiWanGet.mockResolvedValueOnce(userInfo);
    mockAccountData();
    await actAsync(() => fireEvent.click(screen.getByText(messages.common.retry)));
    await waitFor(() => expect(screen.getByText("Wendell")).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("皮肤选择器：列出全部皮肤，默认选中当前皮肤", async () => {
    apiWanGet.mockReturnValue(new Promise(() => undefined));
    await renderMine();
    expect(screen.getByText(messages.skins.title)).toBeTruthy();
    expect(screen.getByText(messages.skins.springFestival)).toBeTruthy();
    expect(screen.getByText(messages.skins.duanwu)).toBeTruthy();
    const active = screen.getByRole("button", { pressed: true });
    expect(active).toBe(screen.getByText(messages.skins.none).closest("button"));
  });
});

describe("MineView 账号数据区块", () => {
  it("未登录：不显示积分概览，收藏 / 分享只给登录引导，且不发账号请求", async () => {
    apiWanGet.mockResolvedValue(notLoggedIn);
    await renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.notLoggedIn)).toBeTruthy());

    expect(screen.queryByText(messages.mine.coinTitle)).toBeNull();
    expect(screen.getByText(messages.mine.syncHint)).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("已登录：积分概览与收藏列表出现（经代理取数）", async () => {
    apiWanGet.mockResolvedValue(userInfo);
    mockAccountData();
    await renderMine();

    await waitFor(() => expect(screen.getByText(messages.mine.coinTitle)).toBeTruthy());
    expect(screen.getByText("近 7 天 +10")).toBeTruthy();
    expect(screen.getByText("收藏的文章")).toBeTruthy();
    expect(apiWanData.mock.calls.map((call) => call[1])).toEqual(
      expect.arrayContaining(["/lg/coin/list/1/json", "/lg/collect/list/0/json?page_size=30"]),
    );
  });

  it("服务端见过会话且登录态查询在途：账号区块用 RSC 预取直出，不经代理取数", async () => {
    apiWanGet.mockReturnValue(new Promise(() => undefined));
    await renderMine({
      hasSession: true,
      coins: Promise.resolve(coinPage),
      rank: Promise.resolve(rankPage),
      collect: Promise.resolve(collectPage),
      shares: Promise.resolve(collectPage),
    });

    expect(screen.getByTestId("user-card-skeleton")).toBeTruthy();
    expect(screen.getByText(messages.mine.coinTitle)).toBeTruthy();
    expect(screen.getByText("近 7 天 +10")).toBeTruthy();
    expect(screen.getByText("收藏的文章")).toBeTruthy();
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("服务端见过会话但客户端确认未登录（会话已失效）：账号区块整块收起", async () => {
    const { WanError } = await import("@/lib/wan/error");
    apiWanGet.mockResolvedValue(notLoggedIn);
    apiWanData.mockRejectedValue(new WanError("business", -1001, "请先登录"));
    await renderMine({ hasSession: true });

    await waitFor(() => expect(screen.getByText(messages.mine.notLoggedIn)).toBeTruthy());
    expect(screen.queryByText(messages.mine.coinTitle)).toBeNull();
    expect(screen.getByText(messages.mine.syncHint)).toBeTruthy();
    // 失效期间最多给登录引导，不留「重试」按钮
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("MineView 积分排行榜与阅读统计", () => {
  it("积分排行榜：未预取时展开经代理取数；我的排名置顶、自己那行带「我」", async () => {
    apiWanGet.mockResolvedValue(userInfo);
    mockAccountData();
    await renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.coinTitle)).toBeTruthy());

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinRankExpand)));
    await waitFor(() => expect(screen.getByText(messages.mine.coinRankMe)).toBeTruthy());
    expect(apiWanData.mock.calls.map((call) => call[1])).toContain("/coin/rank/1/json");
    // 用户卡显示的排名来自 userinfo（42），排行榜顶部给出同一条
    expect(screen.getByText(messages.mine.coinRankMine.replace("{rank}", "42"))).toBeTruthy();
  });

  it("积分排行榜：RSC 预取直出，不经代理取数", async () => {
    apiWanGet.mockResolvedValue(userInfo);
    mockAccountData();
    await renderMine({
      hasSession: true,
      coins: Promise.resolve(coinPage),
      rank: Promise.resolve(rankPage),
      collect: Promise.resolve(collectPage),
      shares: Promise.resolve(collectPage),
    });
    await waitFor(() => expect(screen.getByText(messages.mine.coinTitle)).toBeTruthy());

    await actAsync(() => fireEvent.click(screen.getByText(messages.mine.coinRankExpand)));
    await waitFor(() => expect(screen.getByText(messages.mine.coinRankMe)).toBeTruthy());
    expect(apiWanData).not.toHaveBeenCalled();
  });

  it("未登录：不显示积分概览，也就没有排行榜入口", async () => {
    apiWanGet.mockResolvedValue(notLoggedIn);
    await renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.notLoggedIn)).toBeTruthy());
    expect(screen.queryByText(messages.mine.coinRankExpand)).toBeNull();
  });

  it("阅读统计：没有本地足迹时不出现；有足迹时显示今日篇数（不需要登录）", async () => {
    apiWanGet.mockResolvedValue(notLoggedIn);
    const { container, unmount } = await renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.notLoggedIn)).toBeTruthy());
    expect(screen.queryByText(messages.mine.readTitle)).toBeNull();
    unmount();

    // 足迹时间取锚点日（recordVisit 用的是 Date.now()，与固定锚点不同日）
    const { HISTORY_STORAGE_KEY } = await import("@/lib/history");
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify([{ link: "https://a.com/1", title: "文章", visitedAt: ANCHOR }]),
    );
    await renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.readTitle)).toBeTruthy());
    expect(screen.getByText(messages.mine.readToday.replace("{count}", "1"))).toBeTruthy();
    expect(container).toBeTruthy();
  });
});
