// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import messages from "@/i18n/messages/zh";
import { SKINS } from "@/lib/config/skins";
import { SkinPicker } from "./skin-picker";
import { SkinProvider } from "./skin-provider";

/*
 * 「我的」页皮肤选择器回归：
 * - 列出全部皮肤，默认选中当前皮肤
 * - 点选后立即选中（写 cookie，装饰层 / 调色板立刻生效）
 * - 每张卡片都带 data-skin 预览块（用真实 token 画迷你界面）
 */

function renderPicker() {
  return render(
    <NextIntlClientProvider locale="zh" messages={messages}>
      <SkinProvider initialSkin="none">
        <SkinPicker />
      </SkinProvider>
    </NextIntlClientProvider>,
  );
}

function labelOf(key: string): string {
  return messages.skins[key as keyof typeof messages.skins];
}

function buttonOf(key: string): HTMLElement {
  const button = screen.getByText(labelOf(key)).closest("button");
  if (button === null) {
    throw new Error(`找不到「${labelOf(key)}」的按钮`);
  }
  return button;
}

beforeEach(() => {
  document.cookie = "app_skin=; Max-Age=0; path=/";
});

afterEach(() => {
  cleanup();
  document.cookie = "app_skin=; Max-Age=0; path=/";
});

describe("SkinPicker", () => {
  it("列出全部皮肤，原版默认选中", () => {
    renderPicker();
    expect(screen.getAllByRole("button")).toHaveLength(SKINS.length);
    for (const meta of SKINS) {
      expect(buttonOf(meta.labelKey)).toBeTruthy();
    }
    expect(screen.getByRole("button", { pressed: true })).toBe(buttonOf("none"));
  });

  it("已有 cookie 时选中对应皮肤", () => {
    document.cookie = "app_skin=duanwu; path=/";
    renderPicker();
    expect(screen.getByRole("button", { pressed: true })).toBe(buttonOf("duanwu"));
  });

  it("点选皮肤：立即选中、写入 cookie、切换 <html data-skin>", () => {
    renderPicker();
    fireEvent.click(buttonOf("christmas"));
    expect(screen.getByRole("button", { pressed: true })).toBe(buttonOf("christmas"));
    expect(buttonOf("none").getAttribute("aria-pressed")).toBe("false");
    expect(document.cookie).toContain("app_skin=christmas");
    expect(document.documentElement.dataset.skin).toBe("christmas");
  });

  it("每张卡片都带 data-skin 预览块", () => {
    const { container } = renderPicker();
    for (const meta of SKINS) {
      expect(container.querySelector(`[data-skin="${meta.id}"]`), meta.id).not.toBeNull();
    }
  });
});
