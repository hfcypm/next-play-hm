import { describe, expect, it } from "vitest";
import type { CoinRecord } from "./models";
import { buildCoinTrend, signedCoin, sumCoinTrend } from "./coin-trend";

/*
 * 积分趋势回归：按上海时区分日、窗口固定 7 天、锚点显式传入（SSR 与水合结果一致）。
 */

function record(id: number, date: number, coinCount: number): CoinRecord {
  return { id, coinCount, date, desc: "", reason: "签到" };
}

// 2026-12-03 10:00 +08:00
const ANCHOR = Date.UTC(2026, 11, 3, 2, 0, 0);

describe("buildCoinTrend", () => {
  it("窗口是以锚点所在日为终点的 7 天，升序、无记录的日子补 0", () => {
    const points = buildCoinTrend([], ANCHOR);
    expect(points).toHaveLength(7);
    expect(points[0]?.key).toBe("2026-11-27");
    expect(points[6]?.key).toBe("2026-12-03");
    expect(points.every((point) => point.total === 0)).toBe(true);
    expect(points[6]?.label).toBe("12-03");
  });

  it("同日多条记录累加；窗口外的记录不计入", () => {
    const points = buildCoinTrend(
      [
        record(1, Date.UTC(2026, 11, 3, 1, 0), 10),
        record(2, Date.UTC(2026, 11, 3, 3, 0), 5),
        record(3, Date.UTC(2026, 11, 1, 3, 0), 20),
        record(4, Date.UTC(2026, 11, 1, 3, 0), -3),
        // 窗口外（11-26）
        record(5, Date.UTC(2026, 10, 26, 3, 0), 99),
      ],
      ANCHOR,
    );
    expect(points.map((point) => point.total)).toEqual([0, 0, 0, 0, 17, 0, 15]);
    expect(sumCoinTrend(points)).toBe(32);
  });

  it("按上海时区分日：UTC 前一天 16:00 之后的记录算第二天", () => {
    const points = buildCoinTrend([record(1, Date.UTC(2026, 11, 2, 16, 30), 8)], ANCHOR);
    expect(points[5]?.key).toBe("2026-12-02");
    expect(points[5]?.total).toBe(0);
    expect(points[6]?.total).toBe(8);
  });

  it("跨月 / 跨年边界", () => {
    const points = buildCoinTrend([], Date.UTC(2027, 0, 2, 2, 0));
    expect(points.map((point) => point.key)).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("锚点非法时回落当前时间；days 非法时返回空", () => {
    expect(buildCoinTrend([], Number.NaN)).toHaveLength(7);
    expect(buildCoinTrend([], ANCHOR, 0)).toEqual([]);
    expect(buildCoinTrend([], ANCHOR, 1.5)).toEqual([]);
  });

  it("天数可配置", () => {
    expect(buildCoinTrend([], ANCHOR, 3).map((point) => point.key)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
  });
});

describe("signedCoin", () => {
  it("正数加 +，负数保留 -，0 与非法值显示 0", () => {
    expect(signedCoin(12)).toBe("+12");
    expect(signedCoin(-3)).toBe("-3");
    expect(signedCoin(0)).toBe("0");
    expect(signedCoin(-0)).toBe("0");
    expect(signedCoin(Number.NaN)).toBe("0");
    expect(signedCoin(Number.POSITIVE_INFINITY)).toBe("0");
  });
});
