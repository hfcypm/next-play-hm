// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/zh";
import { clearVisits, readHistory } from "@/lib/history";

/*
 * 文章详情回归：阅读模式渲染节点树、失败回退 iframe、顶栏常驻真实主机名，
 * 「客户端不盲信服务端标签」的纵深防御（script / javascript: 一律不落地），
 * 以及进入详情即记录本地浏览足迹（「我的」页「足迹」Tab 的数据来源）。
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

const { WebDetailView } = await import("./web-detail-view");

const fetchMock = vi.fn<typeof fetch>();
const URL_UNDER_TEST = "https://mp.weixin.qq.com/s/abc";

function readerResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

function renderDetail(url = URL_UNDER_TEST) {
  return render(
    <NextIntlClientProvider locale="zh" messages={messages}>
      <WebDetailView url={url} title="文章标题" />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
  clearVisits();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WebDetailView", () => {
  it("阅读模式：渲染节点树，不使用 iframe", async () => {
    fetchMock.mockResolvedValue(
      readerResponse({
        ok: true,
        nodes: [
          { tag: "h2", children: [{ tag: "#text", text: "小标题" }] },
          { tag: "p", children: [{ tag: "#text", text: "正文内容" }] },
          {
            tag: "a",
            attrs: { href: "https://example.com/x" },
            children: [{ tag: "#text", text: "链接" }],
          },
        ],
      }),
    );
    const { container } = renderDetail();

    await waitFor(() => expect(screen.getByText("正文内容")).toBeTruthy());
    expect(screen.getByText("小标题").tagName).toBe("H2");
    expect(screen.getByText("链接").getAttribute("href")).toBe("https://example.com/x");
    expect(container.querySelector("iframe")).toBeNull();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `/api/reader?url=${encodeURIComponent(URL_UNDER_TEST)}`,
    );
  });

  it("顶栏常驻真实主机名（iframe 里装的是第三方页面，域名必须可见）", async () => {
    fetchMock.mockResolvedValue(readerResponse({ ok: false, error: "content too short" }));
    renderDetail();
    await waitFor(() => expect(screen.getByText("mp.weixin.qq.com")).toBeTruthy());
  });

  it("阅读模式失败（ok:false）→ 回退 iframe，带 sandbox 与 no-referrer", async () => {
    fetchMock.mockResolvedValue(readerResponse({ ok: false, error: "host not allowlisted" }));
    const { container } = renderDetail();

    await waitFor(() => expect(container.querySelector("iframe")).not.toBeNull());
    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toBe(URL_UNDER_TEST);
    expect(iframe?.getAttribute("sandbox")).toContain("allow-scripts");
    expect(iframe?.getAttribute("referrerpolicy")).toBe("no-referrer");
  });

  it("网络失败 → 回退 iframe", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { container } = renderDetail();
    await waitFor(() => expect(container.querySelector("iframe")).not.toBeNull());
  });

  it("纵深防御：响应里的 script / 白名单外标签与 javascript: 链接一律不落地", async () => {
    fetchMock.mockResolvedValue(
      readerResponse({
        ok: true,
        nodes: [
          { tag: "p", children: [{ tag: "#text", text: "正文" }] },
          { tag: "script", children: [{ tag: "#text", text: "alert(1)" }] },
          { tag: "iframe", attrs: { src: "https://evil.example/" } },
          {
            tag: "a",
            attrs: { href: "javascript:alert(1)" },
            children: [{ tag: "#text", text: "恶意链接" }],
          },
          { tag: "img", attrs: { src: "javascript:alert(1)", alt: "x" } },
        ],
      }),
    );
    const { container } = renderDetail();

    await waitFor(() => expect(screen.getByText("正文")).toBeTruthy());
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    const link = screen.getByText("恶意链接");
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBeNull();
  });
});

describe("浏览足迹", () => {
  it("进入详情即记录一条；同一链接再次进入置顶去重", async () => {
    fetchMock.mockResolvedValue(readerResponse({ ok: false, error: "content too short" }));
    const first = renderDetail();
    await waitFor(() => expect(readHistory(window.localStorage)).toHaveLength(1));
    expect(readHistory(window.localStorage)[0]).toMatchObject({
      link: URL_UNDER_TEST,
      title: "文章标题",
    });
    first.unmount();

    renderDetail("https://juejin.cn/post/1");
    await waitFor(() => expect(readHistory(window.localStorage)).toHaveLength(2));
    expect(readHistory(window.localStorage).map((entry) => entry.link)).toEqual([
      "https://juejin.cn/post/1",
      URL_UNDER_TEST,
    ]);
  });

  it("非 http(s) 链接不记录（脏参数不能进本地足迹）", async () => {
    fetchMock.mockResolvedValue(readerResponse({ ok: false, error: "host not allowlisted" }));
    renderDetail("javascript:alert(1)");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(readHistory(window.localStorage)).toEqual([]);
  });
});
