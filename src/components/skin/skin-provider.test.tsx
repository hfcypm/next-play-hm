// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SkinProvider, useSkin } from "./skin-provider";

/*
 * 皮肤状态回归：
 * - <html data-skin> 是所有皮肤 CSS 的开关，状态变化必须同步到 DOM
 * - cookie 是唯一真相：挂载时以 cookie 为准（服务端 HTML 可能来自缓存的旧值）
 * - setSkin 写 cookie 后所有消费者同步更新；连续快速切换时最后一次点击胜出
 */

function Consumer({ id }: { id: string }) {
  const { skin, setSkin } = useSkin();
  return (
    <div>
      <span data-testid={`skin-${id}`}>{skin}</span>
      <button
        type="button"
        data-testid={`pick-${id}-christmas`}
        onClick={() => setSkin("christmas")}
      >
        christmas
      </button>
      <button
        type="button"
        data-testid={`pick-${id}-halloween`}
        onClick={() => setSkin("halloween")}
      >
        halloween
      </button>
      <button type="button" data-testid={`pick-${id}-qixi`} onClick={() => setSkin("qixi")}>
        qixi
      </button>
    </div>
  );
}

function setCookie(value: string): void {
  document.cookie = `app_skin=${value}; path=/`;
}

function clearCookie(): void {
  document.cookie = "app_skin=; Max-Age=0; path=/";
}

function currentSkin(id = "a"): string {
  return screen.getByTestId(`skin-${id}`).textContent ?? "";
}

beforeEach(() => {
  clearCookie();
});

afterEach(() => {
  cleanup();
  clearCookie();
});

describe("SkinProvider", () => {
  it("把当前皮肤同步到 <html data-skin>", () => {
    setCookie("qixi");
    render(
      <SkinProvider initialSkin="qixi">
        <Consumer id="a" />
      </SkinProvider>,
    );
    expect(currentSkin()).toBe("qixi");
    expect(document.documentElement.dataset.skin).toBe("qixi");
  });

  it("挂载时以 cookie 为准（服务端 props 可能是缓存里的旧值）", () => {
    setCookie("duanwu");
    render(
      <SkinProvider initialSkin="none">
        <Consumer id="a" />
      </SkinProvider>,
    );
    expect(currentSkin()).toBe("duanwu");
    expect(document.documentElement.dataset.skin).toBe("duanwu");
  });

  it("非法 cookie 回落原版", () => {
    setCookie("bogus");
    render(
      <SkinProvider initialSkin="none">
        <Consumer id="a" />
      </SkinProvider>,
    );
    expect(currentSkin()).toBe("none");
    expect(document.documentElement.dataset.skin).toBe("none");
  });

  it("setSkin：写 cookie 并立即切换", () => {
    render(
      <SkinProvider initialSkin="none">
        <Consumer id="a" />
      </SkinProvider>,
    );
    act(() => {
      screen.getByTestId("pick-a-christmas").click();
    });
    expect(currentSkin()).toBe("christmas");
    expect(document.documentElement.dataset.skin).toBe("christmas");
    expect(document.cookie).toContain("app_skin=christmas");
  });

  it("连续快速切换：最后一次点击胜出（cookie 不会停在中间值）", () => {
    render(
      <SkinProvider initialSkin="none">
        <Consumer id="a" />
      </SkinProvider>,
    );
    act(() => {
      screen.getByTestId("pick-a-christmas").click();
      screen.getByTestId("pick-a-halloween").click();
      screen.getByTestId("pick-a-qixi").click();
    });
    expect(currentSkin()).toBe("qixi");
    expect(document.cookie).toContain("app_skin=qixi");
  });

  it("同一页面里的多个消费者共享同一个 cookie", () => {
    render(
      <>
        <SkinProvider initialSkin="none">
          <Consumer id="a" />
        </SkinProvider>
        <SkinProvider initialSkin="none">
          <Consumer id="b" />
        </SkinProvider>
      </>,
    );
    act(() => {
      screen.getByTestId("pick-b-halloween").click();
    });
    expect(currentSkin("a")).toBe("halloween");
    expect(currentSkin("b")).toBe("halloween");
  });

  it("水合：服务端 HTML 与 cookie 不一致时，水合后校正且不报 mismatch", async () => {
    setCookie("christmas");
    const tree = (
      <SkinProvider initialSkin="none">
        <Consumer id="a" />
      </SkinProvider>
    );
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(tree);
    // 水合前是服务端渲染的值
    expect(container.querySelector('[data-testid="skin-a"]')?.textContent).toBe("none");

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onRecoverableError = vi.fn();
    try {
      await act(async () => {
        hydrateRoot(container, tree, { onRecoverableError });
      });
      expect(container.querySelector('[data-testid="skin-a"]')?.textContent).toBe("christmas");
      expect(document.documentElement.dataset.skin).toBe("christmas");
      expect(consoleError).not.toHaveBeenCalled();
      expect(onRecoverableError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
      container.remove();
    }
  });

  it("useSkin 必须在 SkinProvider 内使用", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(() => render(<Consumer id="a" />)).toThrow(/SkinProvider/);
    } finally {
      consoleError.mockRestore();
    }
  });
});
