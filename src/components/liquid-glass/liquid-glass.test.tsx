// @vitest-environment happy-dom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAsync } from "@/test-utils/render";
import { LiquidGlass } from "./liquid-glass";

/*
 * 通用玻璃表面：结构与降级链。
 * 测试环境（happy-dom）没有 CSS.supports，所以走「不支持 backdrop-filter: url()」的降级分支：
 * 不挂内联折射、位移图为空，由样式表里的模糊降级接管。
 */

afterEach(() => {
  cleanup();
});

describe("LiquidGlass", () => {
  it("渲染子节点，并带上 .lg 与降级标记", async () => {
    const { container } = await renderAsync(
      <LiquidGlass role="navigation" aria-label="主导航">
        <span>内容</span>
      </LiquidGlass>,
    );
    const root = container.querySelector<HTMLElement>(".lg");
    expect(root).not.toBeNull();
    expect(root?.getAttribute("data-lg-refract")).toBe("false");
    // 降级时不写内联 backdrop-filter（交给样式表）
    expect(root?.style.backdropFilter).toBe("");
    expect(root?.textContent).toContain("内容");
    expect(screen.getByRole("navigation", { name: "主导航" })).toBe(root);
    // 玻璃的三个结构层：滤镜、高光扫过层、内容层
    expect(root?.querySelector("svg.lg-filter")).not.toBeNull();
    expect(root?.querySelector(".lg-sheen")).not.toBeNull();
    expect(root?.querySelector(".lg-content > span")?.textContent).toBe("内容");
  });

  it("滤镜链：位移图 + 模糊层 + 软 / 清晰两层折射，参数可配", async () => {
    const { container } = await renderAsync(
      <LiquidGlass refraction={40} blur={8}>
        x
      </LiquidGlass>,
    );
    const filter = container.querySelector("filter");
    expect(filter?.getAttribute("color-interpolation-filters")).toBe("sRGB");
    expect(filter?.getAttribute("filterUnits")).toBe("userSpaceOnUse");
    expect(container.querySelector("feGaussianBlur")?.getAttribute("stdDeviation")).toBe("8");
    const displacements = container.querySelectorAll("feDisplacementMap");
    expect(displacements).toHaveLength(2);
    for (const node of displacements) {
      expect(node.getAttribute("scale")).toBe("40");
      expect(node.getAttribute("xChannelSelector")).toBe("R");
      expect(node.getAttribute("yChannelSelector")).toBe("G");
    }
    // 位移图要等浏览器里量到尺寸后才生成
    expect(container.querySelector("feImage")?.getAttribute("href")).toBeNull();
    expect(container.querySelector("feComposite")?.getAttribute("operator")).toBe("in");
    expect(container.querySelector("feBlend")?.getAttribute("mode")).toBe("normal");
  });

  it("className 与 style 合并到玻璃本体", async () => {
    const { container } = await renderAsync(
      <LiquidGlass className="custom" style={{ height: "60px" }}>
        x
      </LiquidGlass>,
    );
    const root = container.querySelector<HTMLElement>(".lg");
    expect(root?.classList.contains("custom")).toBe(true);
    expect(root?.style.height).toBe("60px");
  });
});
