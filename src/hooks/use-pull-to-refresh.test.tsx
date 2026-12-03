// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import type { TouchEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePullToRefresh } from "./use-pull-to-refresh";

/*
 * 下拉刷新手势回归：核心是「是否在顶部」必须读 window.scrollY。
 * 上一版读容器 div 的 scrollTop（恒为 0），页面滚到一半下拉也会触发刷新。
 */

function touch(clientY: number): TouchEvent {
  return { touches: [{ clientY }] } as unknown as TouchEvent;
}

function setScrollY(value: number): void {
  Object.defineProperty(window, "scrollY", { value, configurable: true, writable: true });
}

afterEach(() => {
  cleanup();
  setScrollY(0);
});

describe("usePullToRefresh", () => {
  it("页面在顶部 + 下拉超过阈值 → 触发刷新", () => {
    const onRefresh = vi.fn();
    const { result } = renderHook(() => usePullToRefresh(onRefresh, false));

    act(() => result.current.handlers.onTouchStart(touch(0)));
    act(() => result.current.handlers.onTouchMove(touch(200)));
    // 阻尼 0.5 → 100，上限 80
    expect(result.current.pullDistance).toBe(80);
    act(() => result.current.handlers.onTouchEnd());

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(result.current.pullDistance).toBe(0);
  });

  it("页面已滚离顶部 → 不出现刷新位、不触发", () => {
    setScrollY(640);
    const onRefresh = vi.fn();
    const { result } = renderHook(() => usePullToRefresh(onRefresh, false));

    act(() => result.current.handlers.onTouchStart(touch(0)));
    act(() => result.current.handlers.onTouchMove(touch(300)));
    expect(result.current.pullDistance).toBe(0);
    act(() => result.current.handlers.onTouchEnd());

    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("手势中途页面被滚离顶部 → 取消刷新位", () => {
    const onRefresh = vi.fn();
    const { result } = renderHook(() => usePullToRefresh(onRefresh, false));

    act(() => result.current.handlers.onTouchStart(touch(0)));
    act(() => result.current.handlers.onTouchMove(touch(100)));
    expect(result.current.pullDistance).toBe(50);

    setScrollY(120);
    act(() => result.current.handlers.onTouchMove(touch(160)));
    expect(result.current.pullDistance).toBe(0);
    act(() => result.current.handlers.onTouchEnd());
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("下拉不足阈值（<64px）→ 不触发", () => {
    const onRefresh = vi.fn();
    const { result } = renderHook(() => usePullToRefresh(onRefresh, false));

    act(() => result.current.handlers.onTouchStart(touch(0)));
    act(() => result.current.handlers.onTouchMove(touch(100))); // 阻尼后 50
    act(() => result.current.handlers.onTouchEnd());

    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("刷新中再下拉 → 忽略", () => {
    const onRefresh = vi.fn();
    const { result } = renderHook(() => usePullToRefresh(onRefresh, true));

    act(() => result.current.handlers.onTouchStart(touch(0)));
    act(() => result.current.handlers.onTouchMove(touch(300)));
    expect(result.current.pullDistance).toBe(0);
    act(() => result.current.handlers.onTouchEnd());
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
