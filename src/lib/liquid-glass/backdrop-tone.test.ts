// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import {
  backdropTone,
  compositeOver,
  mixColors,
  parseCssColor,
  relativeLuminance,
  resolveBackdropColor,
} from "./backdrop-tone";

/*
 * 玻璃色调自适应的纯计算部分：CSS 颜色解析、层叠合成、亮度 / 彩度换算。
 * resolveBackdropColor 用真实 DOM（happy-dom 的 getComputedStyle）验证「向上找背景色、遇到不透明层即停」。
 */

const near = (actual: number, expected: number, eps = 0.01) =>
  expect(Math.abs(actual - expected)).toBeLessThan(eps);

describe("parseCssColor", () => {
  it("解析 #rgb / #rgba / #rrggbb / #rrggbbaa", () => {
    expect(parseCssColor("#f00")).toEqual({ r: 1, g: 0, b: 0, a: 1 });
    expect(parseCssColor("#00ff0080")).toEqual({ r: 0, g: 1, b: 0, a: 128 / 255 });
    expect(parseCssColor("  #ABC  ")).toEqual({ r: 170 / 255, g: 187 / 255, b: 204 / 255, a: 1 });
    expect(parseCssColor("#0000")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it("解析 rgb() / rgba()（逗号与空格两种写法、百分比通道）", () => {
    expect(parseCssColor("rgb(255, 128, 0)")).toEqual({ r: 1, g: 128 / 255, b: 0, a: 1 });
    expect(parseCssColor("rgba(10, 20, 30, 0.5)")).toEqual({
      r: 10 / 255,
      g: 20 / 255,
      b: 30 / 255,
      a: 0.5,
    });
    expect(parseCssColor("rgb(1 2 3 / 0.25)")).toEqual({
      r: 1 / 255,
      g: 2 / 255,
      b: 3 / 255,
      a: 0.25,
    });
    expect(parseCssColor("rgb(100% 50% 0%)")).toEqual({ r: 1, g: 0.5, b: 0, a: 1 });
    // 越界值夹到 0~1
    expect(parseCssColor("rgb(300, -5, 0)")).toEqual({ r: 1, g: 0, b: 0, a: 1 });
    expect(parseCssColor("rgb(1 2 3 / 50%)")).toEqual({
      r: 1 / 255,
      g: 2 / 255,
      b: 3 / 255,
      a: 0.5,
    });
  });

  it("transparent / 空串 / none / 无法解析的写法", () => {
    expect(parseCssColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseCssColor("")).toBeNull();
    expect(parseCssColor("none")).toBeNull();
    expect(parseCssColor("linear-gradient(red, blue)")).toBeNull();
    expect(parseCssColor("#12345")).toBeNull();
    expect(parseCssColor("#gg0000")).toBeNull();
    expect(parseCssColor("rgb(1, 2)")).toBeNull();
    expect(parseCssColor("rgb(a, b, c)")).toBeNull();
    expect(parseCssColor("rgb(1, 2, 3, x)")).toBeNull();
    expect(parseCssColor("rgb(1, 2, 3, 50%%)")).toBeNull();
  });
});

describe("compositeOver / relativeLuminance / mixColors", () => {
  it("半透明层盖在底色上", () => {
    const result = compositeOver({ r: 1, g: 0, b: 0, a: 0.5 }, { r: 0, g: 0, b: 1 });
    near(result.r, 0.5);
    near(result.g, 0);
    near(result.b, 0.5);
  });

  it("相对亮度：黑 0、白 1、中灰在线性光下约 0.216", () => {
    near(relativeLuminance({ r: 0, g: 0, b: 0 }), 0);
    near(relativeLuminance({ r: 1, g: 1, b: 1 }), 1);
    near(relativeLuminance({ r: 0.5, g: 0.5, b: 0.5 }), 0.214, 0.005);
    near(relativeLuminance({ r: 0, g: 1, b: 0 }), 0.7152);
  });

  it("混色在线性光空间取平均（黑白各半 ≈ 0.5 亮度），空数组回落到白", () => {
    const mixed = mixColors([
      { r: 0, g: 0, b: 0 },
      { r: 1, g: 1, b: 1 },
    ]);
    near(relativeLuminance(mixed), 0.5, 0.001);
    expect(mixColors([])).toEqual({ r: 1, g: 1, b: 1 });
  });
});

describe("backdropTone", () => {
  it("白底：亮度 1、彩度 0", () => {
    const tone = backdropTone([{ r: 1, g: 1, b: 1 }]);
    near(tone.luminance, 1);
    near(tone.chroma, 0);
  });

  it("饱和色：彩度高；深色：亮度低", () => {
    const vivid = backdropTone([{ r: 1, g: 0, b: 0 }]);
    near(vivid.chroma, 1);
    near(vivid.luminance, 0.2126);
    const dark = backdropTone([{ r: 0.05, g: 0.05, b: 0.08 }]);
    expect(dark.luminance).toBeLessThan(0.01);
    expect(dark.chroma).toBeLessThan(0.05);
  });
});

describe("resolveBackdropColor", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    document.documentElement.style.removeProperty("--pal-bg-mid");
  });

  const layer = (background: string, parent?: Element) => {
    const el = document.createElement("div");
    el.style.backgroundColor = background;
    (parent ?? document.body).appendChild(el);
    return el;
  };

  it("没有命中元素时返回 null", () => {
    expect(resolveBackdropColor([])).toBeNull();
  });

  it("向上收集半透明层，遇到不透明层即停（更上层的背景不再参与）", () => {
    const root = layer("rgb(0, 0, 255)");
    const middle = layer("rgba(255, 0, 0, 0.5)", root);
    const leaf = layer("rgba(0, 255, 0, 0.5)", middle);
    // body 没有背景 → 回落到白；绿 50% 盖红 50% 盖蓝
    const color = resolveBackdropColor([leaf]);
    expect(color).not.toBeNull();
    // 绿 50% 盖在（红 50% 盖蓝）之上：(0.5, 0, 0.5) → (0.25, 0.5, 0.25)
    near(color?.r ?? 0, 0.25);
    near(color?.g ?? 0, 0.5);
    near(color?.b ?? 0, 0.25);
  });

  it("整条链都透明时回落到页面根背景 token", () => {
    document.documentElement.style.setProperty("--pal-bg-mid", "rgb(255, 0, 0)");
    const leaf = layer("rgba(0, 0, 0, 0)");
    expect(resolveBackdropColor([leaf])).toEqual({ r: 1, g: 0, b: 0 });
  });

  it("没有 token 时回落到白；显式 fallback 优先", () => {
    const leaf = layer("transparent");
    expect(resolveBackdropColor([leaf])).toEqual({ r: 1, g: 1, b: 1 });
    expect(resolveBackdropColor([leaf], { fallback: "#000" })).toEqual({ r: 0, g: 0, b: 0 });
    // fallback 解析不了时仍回落到白
    expect(resolveBackdropColor([leaf], { fallback: "var(--nope)" })).toEqual({ r: 1, g: 1, b: 1 });
  });

  it("maxDepth 限制向上查找的层数", () => {
    const root = layer("rgb(0, 0, 255)");
    const leaf = layer("rgba(0, 0, 0, 0)", root);
    // 只看 1 层（leaf 自己）→ 透明 → 回落白
    expect(resolveBackdropColor([leaf], { maxDepth: 1 })).toEqual({ r: 1, g: 1, b: 1 });
  });
});
