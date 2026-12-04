/*
 * 浏览足迹（本地）：「我的」页的「足迹」Tab 数据源。
 *
 * wanandroid 没有浏览记录接口，所以足迹只存在浏览器 localStorage：
 * - 纯函数（parse / merge）可单测，不碰全局
 * - 对外用 useSyncExternalStore 的三件套（subscribe / getSnapshot / getServerSnapshot）暴露，
 *   组件不靠 effect + setState 读本地存储（避免水合不一致与「effect 里同步 setState」）
 * - 写入方（文章详情页）与读取方（我的页）通过 subscribe 联动，跨标签页靠 storage 事件
 * - 只接受 http/https 链接：localStorage 可被用户或脚本改写，脏数据不能变成可点击的 javascript:
 * - 阅读统计（近 7 日每日篇数）由同一份足迹聚合而来，见 buildReadTrend
 */

import { daySlots, formatDayKey } from "@/lib/format/time";

export interface HistoryEntry {
  link: string;
  title: string;
  /** 毫秒时间戳 */
  visitedAt: number;
}

export interface ReadTrendPoint {
  /** YYYY-MM-DD（Asia/Shanghai） */
  key: string;
  /** 柱状图下的短标签：MM-DD */
  label: string;
  /** 当日阅读篇数（同一链接只算一篇，重访只刷新时间） */
  count: number;
}

/**
 * 近 days 天每日阅读篇数（以 anchorMs 所在自然日为终点，升序）。
 * 分日规则与积分趋势一致（固定上海时区），两张图的「今天」永远对得上。
 */
export function buildReadTrend(
  entries: readonly HistoryEntry[],
  anchorMs: number,
  days = 7,
): ReadTrendPoint[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.visitedAt <= 0) {
      continue;
    }
    const key = formatDayKey(entry.visitedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return daySlots(anchorMs, days).map((slot) => ({
    ...slot,
    count: counts.get(slot.key) ?? 0,
  }));
}

/** 趋势区间内的阅读篇数合计 */
export function sumReadTrend(points: readonly ReadTrendPoint[]): number {
  return points.reduce((sum, point) => sum + point.count, 0);
}

export const HISTORY_STORAGE_KEY = "playhm:history";
/** 最多保留的条数：超出后丢弃最旧的 */
export const HISTORY_LIMIT = 100;
const TITLE_MAX_LENGTH = 200;

/** 空列表单例：getSnapshot 必须返回稳定引用，否则 useSyncExternalStore 会无限重渲染 */
export const EMPTY_HISTORY: readonly HistoryEntry[] = Object.freeze([]);

/** 只接受 http/https 链接；其余（空串、javascript:、相对路径、坏 URL）一律拒绝 */
export function normalizeHistoryLink(value: unknown): string | null {
  if (typeof value !== "string" || value === "") {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeTitle(value: unknown, link: string): string {
  const title = typeof value === "string" ? value.trim().slice(0, TITLE_MAX_LENGTH) : "";
  if (title !== "") {
    return title;
  }
  try {
    return new URL(link).hostname;
  } catch {
    return link;
  }
}

function normalizeVisitedAt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

/** 解析存储内容：坏 JSON / 非数组 / 脏条目一律丢弃，绝不抛错 */
export function parseHistory(raw: string | null): HistoryEntry[] {
  if (raw === null || raw === "") {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  const entries: HistoryEntry[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const link = normalizeHistoryLink(record.link);
    if (link === null || seen.has(link)) {
      continue;
    }
    seen.add(link);
    entries.push({
      link,
      title: normalizeTitle(record.title, link),
      visitedAt: normalizeVisitedAt(record.visitedAt),
    });
  }
  return entries.slice(0, HISTORY_LIMIT);
}

/** 合并一条新访问：同链接去重并置顶（刷新访问时间），超出上限丢弃最旧的 */
export function mergeHistory(
  entries: readonly HistoryEntry[],
  visit: { link: string; title: string },
  now: number,
): HistoryEntry[] {
  const link = normalizeHistoryLink(visit.link);
  if (link === null) {
    return [...entries];
  }
  const next: HistoryEntry = {
    link,
    title: normalizeTitle(visit.title, link),
    visitedAt: normalizeVisitedAt(now),
  };
  return [next, ...entries.filter((entry) => entry.link !== link)].slice(0, HISTORY_LIMIT);
}

/** 从指定存储读（测试可注入假 Storage） */
export function readHistory(storage: Pick<Storage, "getItem"> | null): HistoryEntry[] {
  if (storage === null) {
    return [];
  }
  try {
    return parseHistory(storage.getItem(HISTORY_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** 写入指定存储；失败（配额 / 隐私模式）静默忽略 */
export function writeHistory(
  storage: Pick<Storage, "setItem"> | null,
  entries: readonly HistoryEntry[],
): boolean {
  if (storage === null) {
    return false;
  }
  try {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

// —— 浏览器侧单例存储（useSyncExternalStore 的数据源）——

const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheEntries: readonly HistoryEntry[] = EMPTY_HISTORY;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Safari 无痕模式等：访问 localStorage 本身就抛
    return null;
  }
}

function rawOf(store: Storage | null): string | null {
  if (store === null) {
    return null;
  }
  try {
    return store.getItem(HISTORY_STORAGE_KEY);
  } catch {
    return null;
  }
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function commit(store: Storage | null, entries: readonly HistoryEntry[]): void {
  if (!writeHistory(store, entries)) {
    return;
  }
  // 同步刷新快照缓存，保证紧随其后的 getSnapshot 拿到新值（引用变化 → 触发重渲染）
  cacheRaw = rawOf(store);
  cacheEntries = entries;
  emit();
}

/** 客户端快照：同一份存储内容只解析一次，返回稳定引用 */
export function getHistorySnapshot(): readonly HistoryEntry[] {
  const raw = rawOf(storage());
  if (cacheRaw !== undefined && raw === cacheRaw) {
    return cacheEntries;
  }
  cacheRaw = raw;
  cacheEntries = parseHistory(raw);
  return cacheEntries;
}

/** 服务端 / 水合快照：恒为空（本地数据在浏览器里才有） */
export function getServerHistorySnapshot(): readonly HistoryEntry[] {
  return EMPTY_HISTORY;
}

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === HISTORY_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 记录一次访问（文章详情页挂载时调用）；非法链接直接忽略 */
export function recordVisit(link: string, title: string): void {
  const target = normalizeHistoryLink(link);
  if (target === null) {
    return;
  }
  const store = storage();
  commit(store, mergeHistory(readHistory(store), { link: target, title }, Date.now()));
}

export function removeVisit(link: string): void {
  const store = storage();
  const entries = readHistory(store);
  const next = entries.filter((entry) => entry.link !== link);
  if (next.length !== entries.length) {
    commit(store, next);
  }
}

export function clearVisits(): void {
  const store = storage();
  if (store === null) {
    return;
  }
  try {
    store.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    return;
  }
  cacheRaw = null;
  cacheEntries = EMPTY_HISTORY;
  emit();
}
