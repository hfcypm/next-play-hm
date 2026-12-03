import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import enMessages from "@/i18n/messages/en";
import zhMessages from "@/i18n/messages/zh";
import {
  APP_SKINS,
  DEFAULT_SKIN,
  isAppSkin,
  resolveSkin,
  SKINS,
  SKIN_COOKIE,
  type AppSkin,
} from "./skins";

/*
 * 皮肤契约（防止「加了皮肤但忘了配套」）：
 * 1. 每个皮肤在 skins.css 里都有 light + .dark 两组完整 token
 * 2. 文字 / 强调色对比度不低于原版的下限（WCAG AA 为主，三级文字沿用原版的宽松下限）
 * 3. 「我的」页用到的名称与描述在中英文案表里都存在
 *
 * 对比度按「前景叠在背景上的最终颜色」计算：卡片 / 胶囊 / 底栏是半透明的，
 * 先与 --pal-bg-mid 合成再算。
 */

/** 去掉注释后再解析，避免注释里的选择器干扰定位 */
const CSS = readFileSync(path.resolve(import.meta.dirname, "../../app/skins.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

const THEMED_SKINS = APP_SKINS.filter((id): id is Exclude<AppSkin, "none"> => id !== "none");

const PAL_TOKENS = [
  "--pal-bg-top",
  "--pal-bg-mid",
  "--pal-bg-bottom",
  "--pal-card",
  "--pal-card-border",
  "--pal-card-shadow",
  "--pal-text-primary",
  "--pal-text-secondary",
  "--pal-text-tertiary",
  "--pal-accent",
  "--pal-idle",
  "--pal-pill",
  "--pal-pill-shadow",
  "--pal-bar",
  "--pal-bar-border",
  "--pal-bar-shadow",
] as const;

/** 取「选择器列表里包含 selector 的那条规则」的声明（选择器可能写成逗号分隔的多条） */
function block(selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|\\n)\\s*${escaped}(?=[\\s,{])`, "g");
  for (let match = pattern.exec(CSS); match !== null; match = pattern.exec(CSS)) {
    const open = CSS.indexOf("{", match.index);
    const selectors = CSS.slice(match.index, open)
      .split(",")
      .map((part) => part.trim());
    if (!selectors.includes(selector)) {
      continue;
    }
    const body = CSS.slice(open + 1, CSS.indexOf("}", open));
    const decls: Record<string, string> = {};
    for (const part of body.split(";")) {
      const colon = part.indexOf(":");
      if (colon > 0) {
        decls[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
      }
    }
    return decls;
  }
  throw new Error(`skins.css 缺少 ${selector}`);
}

type Rgba = [number, number, number, number];

function parseColor(raw: string | undefined): Rgba {
  const value = (raw ?? "").trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex?.[1] !== undefined) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i.exec(value);
  if (rgba === null) {
    throw new Error(`无法解析颜色：${raw}`);
  }
  return [+rgba[1], +rgba[2], +rgba[3], rgba[4] === undefined ? 1 : +rgba[4]];
}

function luminance([r, g, b]: Rgba): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** 半透明前景叠在不透明背景上 */
function over(fg: Rgba, bg: Rgba): Rgba {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}

function contrast(a: Rgba, b: Rgba): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

interface Pair {
  name: string;
  fg: string;
  bg: string;
  /** 背景是半透明 token：先与 --pal-bg-mid 合成 */
  overBgMid?: boolean;
  min: number;
}

const WHITE: Rgba = [255, 255, 255, 1];

const PAIRS: Pair[] = [
  { name: "正文 / 背景", fg: "--pal-text-primary", bg: "--pal-bg-mid", min: 7 },
  { name: "正文 / 背景顶", fg: "--pal-text-primary", bg: "--pal-bg-top", min: 7 },
  { name: "正文 / 背景底", fg: "--pal-text-primary", bg: "--pal-bg-bottom", min: 7 },
  { name: "次级文字 / 背景", fg: "--pal-text-secondary", bg: "--pal-bg-mid", min: 4.5 },
  { name: "三级文字 / 背景", fg: "--pal-text-tertiary", bg: "--pal-bg-mid", min: 2.5 },
  { name: "强调色 / 背景", fg: "--pal-accent", bg: "--pal-bg-mid", min: 3 },
  { name: "白字 / 强调色按钮", fg: "#ffffff", bg: "--pal-accent", min: 3 },
  { name: "正文 / 卡片", fg: "--pal-text-primary", bg: "--pal-card", overBgMid: true, min: 7 },
  {
    name: "次级文字 / 卡片",
    fg: "--pal-text-secondary",
    bg: "--pal-card",
    overBgMid: true,
    min: 4.5,
  },
  {
    name: "三级文字 / 卡片",
    fg: "--pal-text-tertiary",
    bg: "--pal-card",
    overBgMid: true,
    min: 2.5,
  },
  { name: "强调色 / 卡片", fg: "--pal-accent", bg: "--pal-card", overBgMid: true, min: 3 },
  { name: "正文 / 选中胶囊", fg: "--pal-text-primary", bg: "--pal-pill", overBgMid: true, min: 7 },
  {
    name: "次级文字 / 选中胶囊",
    fg: "--pal-text-secondary",
    bg: "--pal-pill",
    overBgMid: true,
    min: 4.5,
  },
  { name: "正文 / 底栏", fg: "--pal-text-primary", bg: "--pal-bar", overBgMid: true, min: 7 },
  { name: "未选中图标 / 底栏", fg: "--pal-idle", bg: "--pal-bar", overBgMid: true, min: 2.5 },
  { name: "强调色 / 底栏", fg: "--pal-accent", bg: "--pal-bar", overBgMid: true, min: 3 },
  { name: "正文 / 浮层", fg: "--pal-text-primary", bg: "--popover", min: 7 },
  { name: "次级文字 / 浮层", fg: "--pal-text-secondary", bg: "--popover", min: 4.5 },
];

describe("皮肤 id", () => {
  it("isAppSkin 只认已登记的 id", () => {
    for (const id of APP_SKINS) {
      expect(isAppSkin(id)).toBe(true);
    }
    for (const bad of ["", "spring_festival", "Spring-Festival", "none ", "xmas", null, 1]) {
      expect(isAppSkin(bad)).toBe(false);
    }
  });

  it("resolveSkin：缺失 / 非法值一律回落原版", () => {
    expect(resolveSkin(undefined)).toBe(DEFAULT_SKIN);
    expect(resolveSkin(null)).toBe(DEFAULT_SKIN);
    expect(resolveSkin("bogus")).toBe(DEFAULT_SKIN);
    expect(resolveSkin("qixi")).toBe("qixi");
  });

  it("SKINS 覆盖全部 id，none 排第一，id 不重复", () => {
    expect(SKINS.map((meta) => meta.id)).toEqual([...APP_SKINS]);
    expect(SKINS[0]?.id).toBe("none");
    expect(new Set(SKINS.map((meta) => meta.labelKey)).size).toBe(SKINS.length);
    expect(SKIN_COOKIE).toBe("app_skin");
  });
});

describe("皮肤契约：skins.css", () => {
  it("none 不覆盖任何 token（原版就是去掉 data-skin 覆盖后的样子）", () => {
    expect(CSS).not.toContain('[data-skin="none"]');
  });

  it.each(THEMED_SKINS)("%s：light / dark 两组 token 齐全", (id) => {
    // 暗色块同时覆盖「根元素自身带 .dark」与「暗色模式下的预览块」
    expect(block(`[data-skin="${id}"]`)).not.toEqual(block(`[data-skin="${id}"].dark`));
    for (const selector of [`[data-skin="${id}"]`, `[data-skin="${id}"].dark`]) {
      const decls = block(selector);
      const missing = PAL_TOKENS.filter((token) => decls[token] === undefined);
      expect(missing, `${selector} 缺少：${missing.join(", ")}`).toEqual([]);
    }
  });

  it.each(THEMED_SKINS)("%s：文字与强调色对比度达标", (id) => {
    for (const selector of [`[data-skin="${id}"]`, `[data-skin="${id}"].dark`]) {
      const decls = block(selector);
      const bgMid = parseColor(decls["--pal-bg-mid"]);
      for (const pair of PAIRS) {
        const fg = pair.fg === "#ffffff" ? WHITE : parseColor(decls[pair.fg]);
        const bg = parseColor(decls[pair.bg]);
        const value = contrast(fg, pair.overBgMid === true ? over(bg, bgMid) : bg);
        expect(value, `${selector} · ${pair.name}`).toBeGreaterThanOrEqual(pair.min);
      }
    }
  });
});

describe("皮肤契约：文案", () => {
  it.each(SKINS)("$id 的名称与描述在中英文案表里都存在", (meta) => {
    for (const table of [zhMessages.skins, enMessages.skins]) {
      const label: unknown = table[meta.labelKey as keyof typeof table];
      const desc: unknown = table[meta.descKey as keyof typeof table];
      expect(typeof label, `label ${meta.labelKey}`).toBe("string");
      expect(typeof desc, `desc ${meta.descKey}`).toBe("string");
    }
  });
});

describe("皮肤契约：装饰层", () => {
  // 回归：粒子层曾经是 z-index:30（画在内容之上），蝙蝠 / 灯笼会压住「我的」页登录卡的文字与按钮
  it.each([".skin-decor--bg", ".skin-decor--fg"])(
    "%s 画在页面内容之下（z-index 为负）",
    (selector) => {
      expect(Number(block(selector)["z-index"])).toBeLessThan(0);
    },
  );

  it("装饰层不拦截点击、不参与选中", () => {
    const decls = block(".skin-decor");
    expect(decls["pointer-events"]).toBe("none");
    expect(decls["user-select"]).toBe("none");
  });
});
