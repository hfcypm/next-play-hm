// @vitest-environment happy-dom
import { act, cleanup, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAsync } from "@/test-utils/render";
import type { LiquidTabItem } from "./liquid-tab-bar";

/*
 * 液态玻璃页签栏：语义（链接 / 按钮、aria-current / aria-pressed）、点击回调、
 * 收缩态（受控 + 滚动自动）以及槽位宽度公式。
 *
 * next/link 换成普通 <a>（测试里没有 App Router 上下文），matchMedia 固定为「不减少动态效果」。
 */

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onClick,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  }) => (
    <a
      href={href}
      {...rest}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    >
      {children}
    </a>
  ),
}));

vi.stubGlobal("matchMedia", (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  dispatchEvent: () => false,
}));

const { LiquidTabBar, liquidTabWidth } = await import("./liquid-tab-bar");

const Icon = (props: { className?: string }) => (
  <svg className={props.className} data-testid="icon" />
);

let scrollY = 0;

const frame = () =>
  new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
  });

async function scrollTo(y: number): Promise<void> {
  await act(async () => {
    scrollY = y;
    window.dispatchEvent(new Event("scroll"));
    await frame();
  });
}

const items = (onSelect = vi.fn()): LiquidTabItem[] => [
  { key: "home", label: "博文", href: "/", icon: Icon, active: true },
  { key: "project", label: "项目", href: "/project", active: false },
  { key: "mine", label: "我", active: false, onSelect },
];

beforeEach(() => {
  scrollY = 0;
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
});

afterEach(() => {
  cleanup();
});

describe("liquidTabWidth", () => {
  it("展开态均分栏宽，收缩态收成紧凑宽度，中间线性插值", () => {
    expect(liquidTabWidth(350, 5, 0)).toBeCloseTo(67.6);
    expect(liquidTabWidth(350, 5, 1)).toBe(46);
    expect(liquidTabWidth(350, 5, 0.5)).toBeCloseTo(56.8);
    // 没有页签时按 1 个算，不会除以 0
    expect(liquidTabWidth(350, 0, 0)).toBe(338);
  });
});

describe("LiquidTabBar", () => {
  it("链接型页签带 href，激活项标 aria-current；按钮型带 aria-pressed", async () => {
    await renderAsync(<LiquidTabBar items={items()} ariaLabel="主导航" />);
    const nav = screen.getByRole("navigation", { name: "主导航" });
    expect(nav.getAttribute("data-collapsed")).toBe("false");

    const home = screen.getByRole("link", { name: "博文" });
    const project = screen.getByRole("link", { name: "项目" });
    const mine = screen.getByRole("button", { name: "我" });
    expect(home.getAttribute("href")).toBe("/");
    expect(home.getAttribute("aria-current")).toBe("page");
    expect(project.getAttribute("href")).toBe("/project");
    expect(project.hasAttribute("aria-current")).toBe(false);
    expect(mine.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByTestId("icon").getAttribute("class")).toBe("lg-tab-svg");
  });

  it("点击按钮型页签触发 onSelect", async () => {
    const onSelect = vi.fn();
    await renderAsync(<LiquidTabBar items={items(onSelect)} ariaLabel="主导航" />);
    await act(async () => {
      screen.getByRole("button", { name: "我" }).click();
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("没有页签时不渲染", async () => {
    const { container } = await renderAsync(<LiquidTabBar items={[]} ariaLabel="主导航" />);
    expect(container.innerHTML).toBe("");
  });

  it("受控收缩：collapsed 反映到 data-collapsed，收缩态点页签先展开", async () => {
    const onSelect = vi.fn();
    const onCollapsedChange = vi.fn();
    await renderAsync(
      <LiquidTabBar
        items={items(onSelect)}
        ariaLabel="主导航"
        collapsed
        onCollapsedChange={onCollapsedChange}
      />,
    );
    expect(screen.getByRole("navigation").getAttribute("data-collapsed")).toBe("true");

    await act(async () => {
      screen.getByRole("link", { name: "项目" }).click();
    });
    expect(onCollapsedChange).toHaveBeenCalledWith(false);

    await act(async () => {
      screen.getByRole("button", { name: "我" }).click();
    });
    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("展开态点页签不触发 onCollapsedChange", async () => {
    const onCollapsedChange = vi.fn();
    await renderAsync(
      <LiquidTabBar items={items()} ariaLabel="主导航" onCollapsedChange={onCollapsedChange} />,
    );
    await act(async () => {
      screen.getByRole("button", { name: "我" }).click();
    });
    expect(onCollapsedChange).not.toHaveBeenCalled();
  });

  it("滚动自动收缩 / 展开", async () => {
    await renderAsync(<LiquidTabBar items={items()} ariaLabel="主导航" />);
    const nav = screen.getByRole("navigation", { name: "主导航" });
    await scrollTo(200);
    expect(nav.getAttribute("data-collapsed")).toBe("true");
    await scrollTo(100);
    expect(nav.getAttribute("data-collapsed")).toBe("false");
  });

  it("collapsible=false：滚动不收缩", async () => {
    await renderAsync(<LiquidTabBar items={items()} ariaLabel="主导航" collapsible={false} />);
    const nav = screen.getByRole("navigation", { name: "主导航" });
    await scrollTo(400);
    expect(nav.getAttribute("data-collapsed")).toBe("false");
  });
});
