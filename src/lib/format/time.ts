/*
 * 时间格式化（固定 Asia/Shanghai 时区）。
 *
 * 为什么不直接用本地时区：wanandroid 是中文社区，而服务端（Vercel 跑在 UTC）与
 * 浏览器时区常常不同。固定时区才能让 SSR 预取的数据与水合后的客户端算出完全一致的
 * 结果，不会出现「服务端算的是 12-02、客户端算的是 12-03」的日期错位。
 */

const TIME_ZONE = "Asia/Shanghai";

const dayFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((item) => item.type === type)?.value ?? "00";
}

/** 毫秒时间戳 → 上海时区的 YYYY-MM-DD */
export function formatDayKey(ms: number): string {
  const parts = dayFormatter.formatToParts(new Date(ms));
  return `${part(parts, "year")}-${part(parts, "month")}-${part(parts, "day")}`;
}

/** 毫秒时间戳 → 上海时区的 MM-DD HH:mm（列表里展示用） */
export function formatMonthDayTime(ms: number): string {
  const parts = timeFormatter.formatToParts(new Date(ms));
  return `${part(parts, "month")}-${part(parts, "day")} ${part(parts, "hour")}:${part(parts, "minute")}`;
}
