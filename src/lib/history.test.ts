// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildReadTrend,
  clearVisits,
  EMPTY_HISTORY,
  getHistorySnapshot,
  getServerHistorySnapshot,
  HISTORY_LIMIT,
  HISTORY_STORAGE_KEY,
  mergeHistory,
  parseHistory,
  readHistory,
  recordVisit,
  removeVisit,
  subscribeHistory,
  sumReadTrend,
  writeHistory,
  type HistoryEntry,
} from "./history";

/*
 * 浏览足迹回归：localStorage 是不可信输入（用户可改、脚本可写）。
 * 规则：坏 JSON / 非数组 / 非 http(s) 链接一律丢弃；同链接去重置顶；上限 100；
 * getSnapshot 引用稳定（useSyncExternalStore 的硬性要求）。
 */

function entry(link: string, visitedAt = 1, title = "标题"): HistoryEntry {
  return { link, title, visitedAt };
}

class FakeStorage {
  readonly data = new Map<string, string>();
  throwOnSet = false;
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.throwOnSet) {
      throw new Error("QuotaExceededError");
    }
    this.data.set(key, value);
  }
}

// 2026-12-03 10:00 +08:00
const ANCHOR = Date.UTC(2026, 11, 3, 2, 0, 0);

describe("buildReadTrend", () => {
  it("按上海时区分日统计篇数；窗口外与非法时间不计；无记录的日子补 0", () => {
    const points = buildReadTrend(
      [
        entry("https://a.com/1", Date.UTC(2026, 11, 3, 1, 0)),
        entry("https://a.com/2", Date.UTC(2026, 11, 3, 3, 0)),
        // 2026-12-03 00:30 +08:00 = 前一天 16:30 UTC → 算 12-03
        entry("https://a.com/3", Date.UTC(2026, 11, 2, 16, 30)),
        // 窗口外（11-26）
        entry("https://a.com/4", Date.UTC(2026, 10, 26, 3, 0)),
        // 非法时间（脏数据）
        entry("https://a.com/5", 0),
      ],
      ANCHOR,
    );
    expect(points).toHaveLength(7);
    expect(points.map((point) => point.count)).toEqual([0, 0, 0, 0, 0, 0, 3]);
    expect(points[6]).toEqual({ key: "2026-12-03", label: "12-03", count: 3 });
    expect(sumReadTrend(points)).toBe(3);
  });

  it("空列表 → 全 0；days 非法 → 空数组；天数可配置", () => {
    expect(buildReadTrend([], ANCHOR).every((point) => point.count === 0)).toBe(true);
    expect(buildReadTrend([], ANCHOR, 0)).toEqual([]);
    expect(buildReadTrend([entry("https://a.com/1", ANCHOR)], ANCHOR, 1)).toEqual([
      { key: "2026-12-03", label: "12-03", count: 1 },
    ]);
  });
});

describe("parseHistory", () => {
  it("空值 / 坏 JSON / 非数组 → 空列表", () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory("")).toEqual([]);
    expect(parseHistory("{oops")).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
  });

  it("丢弃脏条目：非对象、缺 link、非 http(s) 链接", () => {
    const raw = JSON.stringify([
      null,
      42,
      { title: "无链接" },
      { link: "javascript:alert(1)", title: "x", visitedAt: 1 },
      { link: "/relative", title: "x", visitedAt: 1 },
      { link: "https://a.com/1", title: "保留", visitedAt: 5 },
    ]);
    expect(parseHistory(raw)).toEqual([{ link: "https://a.com/1", title: "保留", visitedAt: 5 }]);
  });

  it("同链接只保留第一条；visitedAt 非法 → 0；标题缺失回落主机名", () => {
    const raw = JSON.stringify([
      { link: "https://a.com/1", title: "  第一条  ", visitedAt: "x" },
      { link: "https://a.com/1", title: "第二条", visitedAt: 9 },
      { link: "https://b.com/2", visitedAt: -1 },
    ]);
    expect(parseHistory(raw)).toEqual([
      { link: "https://a.com/1", title: "第一条", visitedAt: 0 },
      { link: "https://b.com/2", title: "b.com", visitedAt: 0 },
    ]);
  });

  it("标题截断到 200 字符", () => {
    const raw = JSON.stringify([{ link: "https://a.com", title: "x".repeat(500), visitedAt: 1 }]);
    expect(parseHistory(raw)[0]?.title).toHaveLength(200);
  });

  it("超过上限只保留前 100 条", () => {
    const raw = JSON.stringify(
      Array.from({ length: 150 }, (_, i) => ({
        link: `https://a.com/${i}`,
        title: "t",
        visitedAt: i,
      })),
    );
    const parsed = parseHistory(raw);
    expect(parsed).toHaveLength(HISTORY_LIMIT);
    expect(parsed[0]?.link).toBe("https://a.com/0");
  });
});

describe("mergeHistory", () => {
  it("新访问置顶", () => {
    const merged = mergeHistory(
      [entry("https://a.com/1")],
      { link: "https://a.com/2", title: "新" },
      9,
    );
    expect(merged.map((item) => item.link)).toEqual(["https://a.com/2", "https://a.com/1"]);
    expect(merged[0]).toEqual({ link: "https://a.com/2", title: "新", visitedAt: 9 });
  });

  it("同链接去重置顶，并刷新访问时间与标题", () => {
    const merged = mergeHistory(
      [entry("https://a.com/1", 1, "旧"), entry("https://a.com/2", 2)],
      { link: "https://a.com/1", title: "新标题" },
      99,
    );
    expect(merged).toEqual([
      { link: "https://a.com/1", title: "新标题", visitedAt: 99 },
      { link: "https://a.com/2", title: "标题", visitedAt: 2 },
    ]);
  });

  it("非法链接：原样返回副本；时间戳非法 → 0", () => {
    const entries = [entry("https://a.com/1")];
    expect(mergeHistory(entries, { link: "javascript:alert(1)", title: "x" }, 9)).toEqual(entries);
    expect(mergeHistory([], { link: "https://a.com", title: "x" }, Number.NaN)[0]?.visitedAt).toBe(
      0,
    );
  });

  it("超过上限丢弃最旧的", () => {
    const entries = Array.from({ length: HISTORY_LIMIT }, (_, i) => entry(`https://a.com/${i}`));
    const merged = mergeHistory(entries, { link: "https://new.com", title: "n" }, 9);
    expect(merged).toHaveLength(HISTORY_LIMIT);
    // 链接经 URL 规范化（裸域名会补上根路径斜杠）
    expect(merged[0]?.link).toBe("https://new.com/");
    expect(merged.at(-1)?.link).toBe(`https://a.com/${HISTORY_LIMIT - 2}`);
  });
});

describe("readHistory / writeHistory（可注入存储）", () => {
  it("读写往返；null 存储安全", () => {
    const store = new FakeStorage();
    expect(readHistory(store)).toEqual([]);
    expect(writeHistory(store, [entry("https://a.com/1")])).toBe(true);
    expect(readHistory(store)).toEqual([entry("https://a.com/1")]);
    expect(readHistory(null)).toEqual([]);
    expect(writeHistory(null, [])).toBe(false);
  });

  it("写入抛错（配额 / 隐私模式）→ false，不抛", () => {
    const store = new FakeStorage();
    store.throwOnSet = true;
    expect(writeHistory(store, [entry("https://a.com/1")])).toBe(false);
  });

  it("读取抛错 → 空列表", () => {
    const store = {
      getItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(readHistory(store)).toEqual([]);
  });
});

describe("浏览器侧单例存储", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("服务端快照恒为空且引用稳定", () => {
    expect(getServerHistorySnapshot()).toBe(EMPTY_HISTORY);
    expect(getServerHistorySnapshot()).toBe(EMPTY_HISTORY);
  });

  it("recordVisit 写入并通知订阅者；快照引用在未变更时稳定", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHistory(listener);

    recordVisit("https://a.com/1", "文章一");
    expect(listener).toHaveBeenCalledTimes(1);
    const snapshot = getHistorySnapshot();
    expect(snapshot).toEqual([
      { link: "https://a.com/1", title: "文章一", visitedAt: expect.any(Number) },
    ]);
    // 引用稳定：useSyncExternalStore 靠它避免无限重渲染
    expect(getHistorySnapshot()).toBe(snapshot);

    recordVisit("https://a.com/2", "文章二");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getHistorySnapshot().map((item) => item.link)).toEqual([
      "https://a.com/2",
      "https://a.com/1",
    ]);
    expect(window.localStorage.getItem(HISTORY_STORAGE_KEY)).toContain("a.com/2");

    unsubscribe();
    recordVisit("https://a.com/3", "文章三");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("重复访问同一篇：置顶并刷新时间，不产生重复", () => {
    recordVisit("https://a.com/1", "旧标题");
    recordVisit("https://a.com/2", "另一篇");
    recordVisit("https://a.com/1", "新标题");
    const snapshot = getHistorySnapshot();
    expect(snapshot).toHaveLength(2);
    expect(snapshot[0]).toMatchObject({ link: "https://a.com/1", title: "新标题" });
  });

  it("非法链接不写入、不通知", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHistory(listener);
    recordVisit("javascript:alert(1)", "x");
    recordVisit("", "x");
    expect(listener).not.toHaveBeenCalled();
    expect(getHistorySnapshot()).toEqual([]);
    unsubscribe();
  });

  it("removeVisit / clearVisits", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHistory(listener);
    recordVisit("https://a.com/1", "一");
    recordVisit("https://a.com/2", "二");
    listener.mockClear();

    removeVisit("https://a.com/nope");
    expect(listener).not.toHaveBeenCalled();

    removeVisit("https://a.com/1");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getHistorySnapshot().map((item) => item.link)).toEqual(["https://a.com/2"]);

    clearVisits();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getHistorySnapshot()).toEqual([]);
    expect(window.localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    unsubscribe();
  });

  it("存储内容被外部改写（其它标签页 storage 事件）→ 订阅者被通知，快照重新解析", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeHistory(listener);
    const before = getHistorySnapshot();
    expect(before).toEqual([]);

    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify([{ link: "https://other.tab/1", title: "别的标签页", visitedAt: 7 }]),
    );
    window.dispatchEvent(new StorageEvent("storage", { key: HISTORY_STORAGE_KEY }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getHistorySnapshot()).toEqual([
      { link: "https://other.tab/1", title: "别的标签页", visitedAt: 7 },
    ]);
    unsubscribe();
  });

  it("localStorage 不可用（访问即抛）→ 读写都安全", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    const listener = vi.fn();
    const unsubscribe = subscribeHistory(listener);
    expect(() => recordVisit("https://a.com/1", "一")).not.toThrow();
    expect(getHistorySnapshot()).toEqual([]);
    expect(() => clearVisits()).not.toThrow();
    expect(() => removeVisit("https://a.com/1")).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
