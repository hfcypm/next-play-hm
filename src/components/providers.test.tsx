// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Providers 回归：nonce 必须透传给 next-themes 的 ThemeProvider。
 * next-themes 的防闪烁内联脚本是它自己用 dangerouslySetInnerHTML 渲染的，Next 不会自动挂 nonce；
 * 漏传的话 CSP 切到 enforce 后该脚本会被 'strict-dynamic' 拦掉（主题闪烁）。
 */

const { themeProvider } = vi.hoisted(() => ({
  themeProvider: vi.fn((props: { children?: React.ReactNode; nonce?: string }) => props.children),
}));
vi.mock("next-themes", () => ({
  ThemeProvider: (props: { children?: React.ReactNode; nonce?: string }) => themeProvider(props),
}));

const { Providers } = await import("./providers");

afterEach(() => {
  cleanup();
  themeProvider.mockClear();
});

describe("Providers", () => {
  it("把 nonce 传给 ThemeProvider", () => {
    render(<Providers nonce="abc123">内容</Providers>);
    expect(themeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        nonce: "abc123",
        attribute: "class",
        defaultTheme: "system",
        enableSystem: true,
        disableTransitionOnChange: true,
      }),
    );
  });

  it("不传 nonce 时不注入（未启用 CSP 的环境）", () => {
    render(<Providers>内容</Providers>);
    expect(themeProvider.mock.calls[0]?.[0].nonce).toBeUndefined();
  });

  it("皮肤装饰层跟随 skin：原版不渲染，圣诞渲染彩灯", () => {
    document.cookie = "app_skin=; Max-Age=0; path=/";
    const none = render(<Providers skin="none">内容</Providers>);
    expect(none.container.querySelector(".skin-decor")).toBeNull();
    cleanup();

    // 真实场景：服务端读到的 cookie 与传入的 skin 一致
    document.cookie = "app_skin=christmas; path=/";
    const christmas = render(<Providers skin="christmas">内容</Providers>);
    expect(christmas.container.querySelector(".skin-bulb")).not.toBeNull();
    document.cookie = "app_skin=; Max-Age=0; path=/";
  });
});
