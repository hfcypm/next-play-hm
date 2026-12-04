import { describe, expect, it } from "vitest";
import { daySlots, formatDayKey, formatMonthDayTime } from "./time";

/*
 * 固定上海时区的格式化回归：服务端（UTC）与浏览器时区不同，结果必须一致。
 */

// 2026-12-03 10:00 +08:00
const ANCHOR = Date.UTC(2026, 11, 3, 2, 0, 0);

describe("formatDayKey", () => {
  it("按上海时区分日（UTC 前一天 16:00 之后属于第二天）", () => {
    expect(formatDayKey(ANCHOR)).toBe("2026-12-03");
    // 2026-12-02 23:30 +08:00 = 15:30 UTC
    expect(formatDayKey(Date.UTC(2026, 11, 2, 15, 30))).toBe("2026-12-02");
    // 2026-12-03 00:30 +08:00 = 前一天 16:30 UTC
    expect(formatDayKey(Date.UTC(2026, 11, 2, 16, 30))).toBe("2026-12-03");
  });

  it("跨年", () => {
    expect(formatDayKey(Date.UTC(2026, 11, 31, 16, 0))).toBe("2027-01-01");
  });
});

describe("formatMonthDayTime", () => {
  it("格式为 MM-DD HH:mm，小时补零且不使用 24 时制", () => {
    expect(formatMonthDayTime(ANCHOR)).toBe("12-03 10:00");
    expect(formatMonthDayTime(Date.UTC(2026, 0, 5, 0, 5))).toBe("01-05 08:05");
    // 2026-12-03 00:05 +08:00 → 00:05 而不是 24:05
    expect(formatMonthDayTime(Date.UTC(2026, 11, 2, 16, 5))).toBe("12-03 00:05");
  });
});

describe("daySlots", () => {
  it("以锚点所在日为终点、向前 days 天，升序；跨月 / 跨年", () => {
    expect(daySlots(ANCHOR, 3)).toEqual([
      { key: "2026-12-01", label: "12-01" },
      { key: "2026-12-02", label: "12-02" },
      { key: "2026-12-03", label: "12-03" },
    ]);
    expect(daySlots(Date.UTC(2027, 0, 2, 2, 0), 7).map((slot) => slot.key)).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("上海时区分日：UTC 前一天 16:00 之后算第二天", () => {
    expect(daySlots(Date.UTC(2026, 11, 2, 16, 30), 1)).toEqual([
      { key: "2026-12-03", label: "12-03" },
    ]);
  });

  it("锚点非法时回落当前时间；days 不是正整数 → 空数组", () => {
    expect(daySlots(Number.NaN, 7)).toHaveLength(7);
    expect(daySlots(ANCHOR, 0)).toEqual([]);
    expect(daySlots(ANCHOR, -1)).toEqual([]);
    expect(daySlots(ANCHOR, 1.5)).toEqual([]);
  });
});
