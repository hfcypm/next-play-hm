/*
 * 玻璃下方的「底色」采样与色调计算：液态玻璃的透明度 / 饱和度要随底层内容自适应，
 * 浏览器又不允许读取 backdrop 像素，所以退一步——看玻璃正下方是哪些元素、
 * 把它们的背景色按层合成，得到一个近似底色，再据此调整玻璃的色调。
 *
 * 这里只做纯计算与 DOM 读取（无 React 依赖）；采样时机由
 * components/liquid-glass/use-backdrop-tone.ts 控制（滚动停下来才采样，避免每帧读样式）。
 */

export interface Rgb {
  /** 0~1，sRGB */
  r: number;
  g: number;
  b: number;
}

export interface Rgba extends Rgb {
  /** 0~1 */
  a: number;
}

export interface BackdropTone {
  /** 相对亮度 0~1（线性光） */
  luminance: number;
  /** 彩度：sRGB 三通道的 max - min，0 = 纯灰 */
  chroma: number;
}

const WHITE: Rgb = { r: 1, g: 1, b: 1 };

/** 解析 CSS 颜色：#rgb / #rrggbb / #rrggbbaa / rgb() / rgba() / transparent；其余（渐变、oklch…）返回 null */
export function parseCssColor(value: string): Rgba | null {
  const input = value.trim().toLowerCase();
  if (input === "" || input === "none") {
    return null;
  }
  if (input === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  if (input.startsWith("#")) {
    const hex = input.slice(1);
    const expand = (part: string) =>
      Number.parseInt(part.length === 1 ? part + part : part, 16) / 255;
    if (hex.length === 3 || hex.length === 4) {
      if (!/^[0-9a-f]+$/.test(hex)) return null;
      return {
        r: expand(hex[0] ?? "0"),
        g: expand(hex[1] ?? "0"),
        b: expand(hex[2] ?? "0"),
        a: hex.length === 4 ? expand(hex[3] ?? "f") : 1,
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      if (!/^[0-9a-f]+$/.test(hex)) return null;
      return {
        r: expand(hex.slice(0, 2)),
        g: expand(hex.slice(2, 4)),
        b: expand(hex.slice(4, 6)),
        a: hex.length === 8 ? expand(hex.slice(6, 8)) : 1,
      };
    }
    return null;
  }

  const fn = /^rgba?\(([^)]*)\)$/.exec(input);
  if (fn === null) {
    return null;
  }
  // 兼容 rgb(1 2 3 / 0.5) 与 rgb(1, 2, 3, 0.5)
  const [channels, slashAlpha] = (fn[1] ?? "").split("/");
  const parts = (channels ?? "")
    .trim()
    .split(/[\s,]+/)
    .filter((part) => part !== "");
  if (parts.length < 3) {
    return null;
  }
  // 通道可以是数字（0~255）或百分比
  const ratio = (part: string, scale: number) => {
    const percent = part.endsWith("%");
    const raw = Number(percent ? part.slice(0, -1) : part);
    if (!Number.isFinite(raw)) {
      return null;
    }
    return percent ? raw / 100 : raw / scale;
  };
  const r = ratio(parts[0] ?? "", 255);
  const g = ratio(parts[1] ?? "", 255);
  const b = ratio(parts[2] ?? "", 255);
  const alphaPart = slashAlpha !== undefined ? slashAlpha.trim() : parts[3];
  const a = alphaPart === undefined || alphaPart === "" ? 1 : ratio(alphaPart, 1);
  if (r === null || g === null || b === null || a === null) {
    return null;
  }
  return {
    r: Math.min(1, Math.max(0, r)),
    g: Math.min(1, Math.max(0, g)),
    b: Math.min(1, Math.max(0, b)),
    a: Math.min(1, Math.max(0, a)),
  };
}

/** 半透明层盖在底色上（sRGB 空间线性混合，与浏览器合成一致） */
export function compositeOver(top: Rgba, bottom: Rgb): Rgb {
  return {
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
  };
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function toSrgb(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

/** WCAG 相对亮度（线性光） */
export function relativeLuminance(color: Rgb): number {
  return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
}

/** 多个采样点的平均色：在线性光空间取平均（与肉眼的亮度混合一致） */
export function mixColors(colors: readonly Rgb[]): Rgb {
  if (colors.length === 0) {
    return WHITE;
  }
  let r = 0;
  let g = 0;
  let b = 0;
  for (const color of colors) {
    r += toLinear(color.r);
    g += toLinear(color.g);
    b += toLinear(color.b);
  }
  return {
    r: toSrgb(r / colors.length),
    g: toSrgb(g / colors.length),
    b: toSrgb(b / colors.length),
  };
}

/** 底色 → 亮度 / 彩度（玻璃据此调色调与饱和度） */
export function backdropTone(colors: readonly Rgb[]): BackdropTone {
  const mixed = mixColors(colors);
  return {
    luminance: relativeLuminance(mixed),
    chroma: Math.max(mixed.r, mixed.g, mixed.b) - Math.min(mixed.r, mixed.g, mixed.b),
  };
}

/** 页面根背景（渐变无法采样，取调色板的中间色） */
function rootBackground(): Rgba | null {
  if (typeof getComputedStyle !== "function" || typeof document === "undefined") {
    return null;
  }
  const token = getComputedStyle(document.documentElement).getPropertyValue("--pal-bg-mid").trim();
  return parseCssColor(token);
}

/**
 * 把「玻璃正下方那一摞元素」解析成一个合成后的底色。
 * 从命中元素向上逐层收集非透明背景色，遇到不透明层即停；都没设背景则回落到页面根背景。
 */
export function resolveBackdropColor(
  hits: readonly Element[],
  options: { fallback?: string; maxDepth?: number } = {},
): Rgb | null {
  const first = hits[0];
  if (first === undefined) {
    return null;
  }
  const maxDepth = options.maxDepth ?? 16;
  const layers: Rgba[] = [];
  let node: Element | null = first;
  let depth = 0;
  while (node !== null && depth < maxDepth) {
    const color = parseCssColor(getComputedStyle(node).backgroundColor);
    if (color !== null && color.a > 0) {
      layers.push(color);
      if (color.a >= 1) {
        break;
      }
    }
    node = node.parentElement;
    depth += 1;
  }
  const fallback = (options.fallback === undefined ? null : parseCssColor(options.fallback)) ??
    rootBackground() ?? { ...WHITE, a: 1 };
  // 只保留 RGB：返回值是「合成后的颜色」，不带 alpha
  let result: Rgb = { r: fallback.r, g: fallback.g, b: fallback.b };
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const layer = layers[i];
    if (layer !== undefined) {
      result = compositeOver(layer, result);
    }
  }
  return result;
}
