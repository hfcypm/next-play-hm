/*
 * 时间格式化（固定 Asia/Shanghai 时区）。
 *
 * 为什么不直接用本地时区：wanandroid 是中文社区，而服务端（Vercel 跑在 UTC）与
 * 浏览器时区常常不同。固定时区才能让 SSR 预取的数据与水合后的客户端算出完全一致的
 * 结果，不会出现「服务端算的是 12-02、客户端算的是 12-03」的日期错位。
 */

const TIME_ZONE = "Asia/Shanghai";
const DAY_MS = 86_400_000;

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

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export interface DaySlot {
  /** YYYY-MM-DD（Asia/Shanghai） */
  key: string;
  /** 柱状图下的短标签：MM-DD */
  label: string;
}

/**
 * 以 anchorMs 所在自然日（上海时区）为终点、向前 days 天的日期槽（升序）。
 * 积分趋势与阅读统计共用同一套分日规则，保证两张图的「今天」永远一致。
 * anchorMs 非法时回落当前时间；days 不是正整数时返回空数组。
 */
export function daySlots(anchorMs: number, days: number): DaySlot[] {
  if (!Number.isInteger(days) || days < 1) {
    return [];
  }
  const anchor = Number.isFinite(anchorMs) ? anchorMs : Date.now();
  const [year, month, day] = formatDayKey(anchor).split("-").map(Number);
  const anchorDay = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);

  const slots: DaySlot[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(anchorDay - offset * DAY_MS);
    const key = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    slots.push({ key, label: key.slice(5) });
  }
  return slots;
}
