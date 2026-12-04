import { formatDayKey } from "@/lib/format/time";
import type { CoinRecord } from "./models";

/*
 * 积分趋势：把积分明细按「自然日」聚合，供「我的」页的近 7 日柱状图与「近 7 天积分」使用。
 *
 * 分日与时间格式化统一走 lib/format/time（固定 Asia/Shanghai 时区）：
 * 服务端（Vercel 跑在 UTC）与浏览器时区常常不同，固定时区才能让 SSR 预取的数据与
 * 水合后的客户端算出完全一致的结果。
 *
 * anchorMs 由调用方显式传入（服务端渲染时刻），不用 Date.now()：
 * 同一份记录在 SSR 与水合后得到完全相同的柱子，不会因为跨零点而抖动。
 */

const DAY_MS = 86_400_000;

export interface CoinTrendPoint {
  /** YYYY-MM-DD（Asia/Shanghai） */
  key: string;
  /** 柱状图下的短标签：MM-DD */
  label: string;
  /** 当日积分变动合计 */
  total: number;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * 生成以 anchorMs 所在自然日为终点、向前 days 天的每日积分合计（升序）。
 * 没有记录的日子补 0；窗口外的记录不计入。
 */
export function buildCoinTrend(
  records: readonly CoinRecord[],
  anchorMs: number,
  days = 7,
): CoinTrendPoint[] {
  if (!Number.isInteger(days) || days < 1) {
    return [];
  }
  const anchor = Number.isFinite(anchorMs) ? anchorMs : Date.now();
  const [year, month, day] = formatDayKey(anchor).split("-").map(Number);
  const anchorDay = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);

  const totals = new Map<string, number>();
  for (const record of records) {
    const key = formatDayKey(record.date);
    totals.set(key, (totals.get(key) ?? 0) + record.coinCount);
  }

  const points: CoinTrendPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(anchorDay - offset * DAY_MS);
    const key = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    points.push({ key, label: key.slice(5), total: totals.get(key) ?? 0 });
  }
  return points;
}

/** 趋势区间内的积分合计 */
export function sumCoinTrend(points: readonly CoinTrendPoint[]): number {
  return points.reduce((sum, point) => sum + point.total, 0);
}

/** 带符号的积分文案：正数加「+」，负数保留「-」，0 与非法值显示「0」 */
export function signedCoin(value: number): string {
  if (!Number.isFinite(value) || value === 0) {
    return "0";
  }
  return value > 0 ? `+${value}` : String(value);
}
