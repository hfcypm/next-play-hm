// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_SKINS, type AppSkin } from "@/lib/config/skins";

/*
 * 装饰层回归：
 * - 原版不渲染任何装饰；每个皮肤都有背景 + 前景两层，且都是 aria-hidden（不进无障碍树）
 * - 输出必须是确定的（不能用 Math.random，否则 SSR 与水合不一致）
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/settings", () => ({ setAppSkin: vi.fn(async () => undefined) }));

const { SkinDecorLayer } = await import("./skin-decor");

type ThemedSkin = Exclude<AppSkin, "none">;

const THEMED_SKINS = APP_SKINS.filter((id): id is ThemedSkin => id !== "none");

/** 每个皮肤至少要有它的代表装饰 */
const SIGNATURE: Record<ThemedSkin, string> = {
  "spring-festival": ".skin-lantern",
  christmas: ".skin-bulb",
  halloween: ".skin-pumpkin",
  "mid-autumn": ".skin-moon--autumn",
  qixi: ".skin-bridge-dot",
  duanwu: ".skin-zongzi",
};

afterEach(() => {
  cleanup();
});

describe("SkinDecorLayer", () => {
  it("原版不渲染任何装饰", () => {
    const { container } = render(<SkinDecorLayer skin="none" />);
    expect(container.firstChild).toBeNull();
  });

  it.each(THEMED_SKINS)("%s：背景 + 前景两层，aria-hidden，带代表装饰与 SVG", (skin) => {
    const { container, getByTestId } = render(<SkinDecorLayer skin={skin} />);
    const bg = getByTestId("skin-decor-bg");
    const fg = getByTestId("skin-decor-fg");
    expect(bg.getAttribute("aria-hidden")).toBe("true");
    expect(fg.getAttribute("aria-hidden")).toBe("true");
    expect(bg.className).toContain("skin-decor--bg");
    expect(fg.className).toContain("skin-decor--fg");
    expect(container.querySelector(SIGNATURE[skin])).not.toBeNull();
    expect(container.querySelectorAll("svg").length).toBeGreaterThan(0);
  });

  it("输出是确定的（两次渲染完全一致）", () => {
    for (const skin of THEMED_SKINS) {
      const first = render(<SkinDecorLayer skin={skin} />).container.innerHTML;
      cleanup();
      const second = render(<SkinDecorLayer skin={skin} />).container.innerHTML;
      expect(second, skin).toBe(first);
    }
  });

  // 两层都是负 z-index（见 lib/config/skins.test.ts），同层级下按 DOM 顺序绘制：
  // 粒子层必须在背景层之后，才能叠在灯笼 / 月亮之上而不是被它们盖住
  it("粒子层在背景层之后（DOM 顺序决定叠放次序）", () => {
    for (const skin of THEMED_SKINS) {
      const { getByTestId } = render(<SkinDecorLayer skin={skin} />);
      expect(getByTestId("skin-decor-bg").nextElementSibling, skin).toBe(
        getByTestId("skin-decor-fg"),
      );
      cleanup();
    }
  });
});
