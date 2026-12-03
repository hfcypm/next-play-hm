// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/zh";

/*
 * 「我的」页登录态回归：加载中 → 骨架；未登录 / 已登录 / 失败三态各自正确。
 * 上一版把「加载中」与「失败」都画成「未登录」，已登录用户会看到闪烁。
 */

const { apiWanGet, apiWan } = vi.hoisted(() => ({ apiWanGet: vi.fn(), apiWan: vi.fn() }));
vi.mock("@/lib/wan/api-client", () => ({
  apiWanGet,
  apiWan,
  apiWanData: vi.fn(),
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

function renderMine() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="zh" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <SkinProvider initialSkin="none">
          <MineView languageMode="system" />
        </SkinProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  apiWanGet.mockReset();
  apiWan.mockReset();
  document.cookie = "app_skin=; Max-Age=0; path=/";
});

afterEach(() => {
  cleanup();
});

describe("MineView 登录态", () => {
  it("加载中：显示骨架，不显示「未登录」", () => {
    apiWanGet.mockReturnValue(new Promise(() => undefined));
    renderMine();
    expect(screen.getByTestId("user-card-skeleton")).toBeTruthy();
    expect(screen.queryByText(messages.mine.notLoggedIn)).toBeNull();
    expect(screen.queryByText(messages.mine.logout)).toBeNull();
  });

  it("未登录（-1001 → null）：显示未登录卡与去登录按钮", async () => {
    apiWanGet.mockResolvedValue({ errorCode: -1001, errorMsg: "请先登录", data: null });
    renderMine();
    await waitFor(() => expect(screen.getByText(messages.mine.notLoggedIn)).toBeTruthy());
    expect(screen.getByText(messages.mine.goLogin)).toBeTruthy();
    expect(screen.queryByTestId("user-card-skeleton")).toBeNull();
  });

  it("去登录按钮：手机端整宽，宽屏收成胶囊（不被拉成横贯整卡的长条）", async () => {
    apiWanGet.mockResolvedValue({ errorCode: -1001, errorMsg: "请先登录", data: null });
    renderMine();
    const button = await screen.findByRole("button", { name: messages.mine.goLogin });
    // 布局契约（Tailwind 类名即规格）：w-full 只在手机端生效，sm 起按内容宽度 + 最小宽度
    expect(button.className).toContain("w-full");
    expect(button.className).toContain("sm:w-auto");
    expect(button.className).toContain("sm:min-w-40");
  });

  it("已登录：显示昵称与积分 / 等级 / 排名，以及退出入口", async () => {
    apiWanGet.mockResolvedValue(userInfo);
    renderMine();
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
    renderMine();

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("alert").textContent).toContain("超时");
    expect(screen.queryByText(messages.mine.notLoggedIn)).toBeNull();

    apiWanGet.mockResolvedValueOnce(userInfo);
    fireEvent.click(screen.getByText(messages.common.retry));
    await waitFor(() => expect(screen.getByText("Wendell")).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("皮肤选择器：列出全部皮肤，默认选中当前皮肤", () => {
    apiWanGet.mockReturnValue(new Promise(() => undefined));
    renderMine();
    expect(screen.getByText(messages.skins.title)).toBeTruthy();
    expect(screen.getByText(messages.skins.springFestival)).toBeTruthy();
    expect(screen.getByText(messages.skins.duanwu)).toBeTruthy();
    const active = screen.getByRole("button", { pressed: true });
    expect(active).toBe(screen.getByText(messages.skins.none).closest("button"));
  });
});
