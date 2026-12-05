import { describe, expect, it } from "vitest";
import { buildLensMap, lensMapSpecKey, type LensMapSpec } from "./lens-map";

/*
 * 透镜位移图回归：通道约定（R/G = 位移、B = 清晰层遮罩）与「只有边缘透镜带内有位移」这一几何事实。
 * 曾经把「到边缘的距离」写反（内部取 0），结果整块玻璃都在位移、文字出现重影 —— 这里就是防它再犯的。
 */

const BASE: LensMapSpec = {
  width: 100,
  height: 40,
  radius: 20,
  bezel: 12,
  ring: 0.5,
  power: 2,
  pixelRatio: 1,
};

const px = (map: ReturnType<typeof buildLensMap>, x: number, y: number) => {
  const i = (y * map.width + x) * 4;
  return {
    r: map.data[i] ?? 0,
    g: map.data[i + 1] ?? 0,
    b: map.data[i + 2] ?? 0,
    a: map.data[i + 3] ?? 0,
  };
};

describe("buildLensMap", () => {
  it("尺寸与像素倍率一致，且数据长度正确", () => {
    const map = buildLensMap(BASE);
    expect(map.width).toBe(100);
    expect(map.height).toBe(40);
    expect(map.data).toHaveLength(100 * 40 * 4);

    const doubled = buildLensMap({ ...BASE, pixelRatio: 2 });
    expect(doubled.width).toBe(200);
    expect(doubled.height).toBe(80);
    expect(doubled.data).toHaveLength(200 * 80 * 4);
  });

  it("像素倍率夹在 1~2，尺寸不超过上限", () => {
    expect(buildLensMap({ ...BASE, pixelRatio: 0.5 }).width).toBe(100);
    expect(buildLensMap({ ...BASE, pixelRatio: 9 }).width).toBe(200);
    const huge = buildLensMap({ ...BASE, width: 3000, height: 3000, pixelRatio: 2 });
    expect(huge.width).toBe(2048);
    expect(huge.height).toBe(2048);
  });

  it("中心（透镜带之外）零位移、无清晰层", () => {
    const map = buildLensMap(BASE);
    const center = px(map, 50, 20);
    expect(center).toEqual({ r: 128, g: 128, b: 0, a: 255 });
  });

  it("四条边的位移都指向玻璃内侧（凸透镜放大），且不透明度恒为 255", () => {
    const map = buildLensMap(BASE);
    const top = px(map, 50, 0);
    const bottom = px(map, 50, 39);
    const left = px(map, 0, 20);
    const right = px(map, 99, 20);

    // 上边：法线朝上 → G > 128 → 取样点下移；左右不变
    expect(top.g).toBeGreaterThan(240);
    expect(top.r).toBe(128);
    // 下边：G < 128 → 取样点上移
    expect(bottom.g).toBeLessThan(16);
    expect(bottom.r).toBe(128);
    // 左边：R > 128 → 取样点右移；右边相反
    expect(left.r).toBeGreaterThan(240);
    expect(right.r).toBeLessThan(16);
    // 像素中心在 y = 20.5（不在中线上），左右两端的法线带一点点 y 分量
    expect(left.g).toBeGreaterThanOrEqual(124);
    expect(left.g).toBeLessThanOrEqual(128);
    expect(right.g).toBeGreaterThanOrEqual(124);
    expect(right.g).toBeLessThanOrEqual(128);

    for (const p of [top, bottom, left, right]) {
      expect(p.a).toBe(255);
      expect(p.b).toBe(255);
    }
  });

  it("越靠外沿位移越大，到透镜带内沿归零", () => {
    const map = buildLensMap(BASE);
    // 第 n 行的像素中心距上边 n + 0.5px
    const edge = px(map, 50, 0).g; // 0.5px
    const middle = px(map, 50, 4).g; // 4.5px
    const inner = px(map, 50, 7).g; // 7.5px
    const beyond = px(map, 50, 11).g; // 11.5px

    expect(edge).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(inner);
    // 离内沿还有 4.5px 时只剩十几的位移
    expect(inner - 128).toBeLessThan(20);
    expect(inner - 128).toBeGreaterThan(0);
    expect(beyond - 128).toBeLessThan(inner - 128);
    // 12.5px ≥ bezel：零位移
    expect(px(map, 50, 12).g).toBe(128);
  });

  it("清晰层遮罩从外沿向内平滑淡出", () => {
    const map = buildLensMap(BASE);
    // ring = 0.5：最外沿 6px 完全清晰，之后平滑淡出，12px 处归零
    const outer = px(map, 50, 0).b;
    const mid = px(map, 50, 8).b;
    const inner = px(map, 50, 10).b;
    const beyond = px(map, 50, 11).b;
    expect(outer).toBe(255);
    expect(outer).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(inner);
    expect(inner).toBeGreaterThan(beyond);
    expect(beyond).toBeGreaterThanOrEqual(0);
    expect(px(map, 50, 20).b).toBe(0);
  });

  it("圆角缺口（形状之外）按贴边处理：仍有位移，不透明度 255", () => {
    const map = buildLensMap(BASE);
    const corner = px(map, 0, 0);
    expect(corner.a).toBe(255);
    // 左上角：法线指向左上 → R、G 都 > 128
    expect(corner.r).toBeGreaterThan(200);
    expect(corner.g).toBeGreaterThan(200);
    expect(corner.b).toBe(255);
  });

  it("bezel = 0：整张图零位移；ring = 0：没有清晰层", () => {
    const flat = buildLensMap({ ...BASE, bezel: 0 });
    for (let i = 0; i < flat.data.length; i += 4) {
      expect(flat.data[i]).toBe(128);
      expect(flat.data[i + 1]).toBe(128);
    }

    const noRing = buildLensMap({ ...BASE, ring: 0 });
    for (let i = 2; i < noRing.data.length; i += 4) {
      expect(noRing.data[i]).toBe(0);
    }
  });

  it("圆角不超过半边长；power < 1 夹到 1", () => {
    const boxy = buildLensMap({ ...BASE, radius: 999 });
    // 圆角被夹到 20（高 40 的一半）：上边中点仍在透镜带内
    expect(px(boxy, 50, 0).g).toBeGreaterThan(128);
    const clamped = buildLensMap({ ...BASE, power: 0 });
    const expected = buildLensMap({ ...BASE, power: 1 });
    expect(clamped.data).toEqual(expected.data);
  });

  it("非法像素倍率回落到 1", () => {
    const map = buildLensMap({ ...BASE, pixelRatio: Number.NaN });
    expect(map.width).toBe(100);
  });
});

describe("lensMapSpecKey", () => {
  it("同参数同键，尺寸或光学参数变化则键不同", () => {
    expect(lensMapSpecKey(BASE)).toBe(lensMapSpecKey({ ...BASE }));
    expect(lensMapSpecKey(BASE)).not.toBe(lensMapSpecKey({ ...BASE, width: 101 }));
    expect(lensMapSpecKey(BASE)).not.toBe(lensMapSpecKey({ ...BASE, bezel: 13 }));
    expect(lensMapSpecKey(BASE)).not.toBe(lensMapSpecKey({ ...BASE, ring: 0.6 }));
    expect(lensMapSpecKey(BASE)).not.toBe(lensMapSpecKey({ ...BASE, pixelRatio: 2 }));
  });
});
