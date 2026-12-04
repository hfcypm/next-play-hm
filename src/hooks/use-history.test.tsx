// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearVisits, HISTORY_STORAGE_KEY, recordVisit } from "@/lib/history";
import { useHistory } from "./use-history";

/*
 * 浏览足迹 hook 回归：订阅 localStorage 快照（写入即重渲染）、删除 / 清空、
 * 跨标签页 storage 事件同步。服务端 / 水合首帧的「未就绪」快照由 lib/history 单测覆盖。
 */

beforeEach(() => {
  window.localStorage.clear();
  clearVisits();
});

afterEach(() => {
  cleanup();
});

describe("useHistory", () => {
  it("订阅快照：记录后自动重渲染，同链接置顶去重", () => {
    const { result } = renderHook(() => useHistory());
    expect(result.current.ready).toBe(true);
    expect(result.current.entries).toEqual([]);

    act(() => recordVisit("https://a.com/1", "文章一"));
    expect(result.current.entries.map((entry) => entry.title)).toEqual(["文章一"]);

    act(() => recordVisit("https://b.com/2", "文章二"));
    expect(result.current.entries.map((entry) => entry.title)).toEqual(["文章二", "文章一"]);

    act(() => recordVisit("https://a.com/1", "文章一（重读）"));
    expect(result.current.entries.map((entry) => entry.title)).toEqual([
      "文章一（重读）",
      "文章二",
    ]);
  });

  it("remove：只删指定链接；clear：清空", () => {
    act(() => recordVisit("https://a.com/1", "文章一"));
    act(() => recordVisit("https://b.com/2", "文章二"));
    const { result } = renderHook(() => useHistory());
    expect(result.current.entries).toHaveLength(2);

    act(() => result.current.remove("https://a.com/1"));
    expect(result.current.entries.map((entry) => entry.title)).toEqual(["文章二"]);

    act(() => result.current.clear());
    expect(result.current.entries).toEqual([]);
    expect(window.localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
  });

  it("remove 不存在的链接：不动存储", () => {
    act(() => recordVisit("https://a.com/1", "文章一"));
    const { result } = renderHook(() => useHistory());
    const before = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    act(() => result.current.remove("https://nope.example/"));
    expect(result.current.entries).toHaveLength(1);
    expect(window.localStorage.getItem(HISTORY_STORAGE_KEY)).toBe(before);
  });

  it("跨标签页 storage 事件 → 同步", () => {
    const { result } = renderHook(() => useHistory());
    act(() => {
      window.localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify([{ link: "https://c.com/3", title: "别处写入", visitedAt: 5 }]),
      );
      window.dispatchEvent(new StorageEvent("storage", { key: HISTORY_STORAGE_KEY }));
    });
    expect(result.current.entries[0]?.title).toBe("别处写入");
  });
});
