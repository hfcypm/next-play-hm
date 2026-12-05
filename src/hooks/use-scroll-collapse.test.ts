// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScrollCollapse } from "./use-scroll-collapse";

/*
 * 滚动收缩 / 展开回归：
 * - 连续同向滚动超过阈值才切换，方向反转重新累计（抖动不来回跳）
 * - 回到顶部附近强制展开；resetKey 变化回到展开态；enabled=false 不监听
 * - 手动 setCollapsed 可用；卸载后不再响应，并取消未完成的 rAF
 */

// happy-dom 的 window.scrollY 只读：用可配置的 getter 顶替，测试里改这个变量
let scrollY = 0;

const frame = () =>
  new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
  });

/** 改 scrollY 并派发 scroll 事件，等 hook 的 rAF 回调跑完 */
async function scrollTo(y: number): Promise<void> {
  await act(async () => {
    scrollY = y;
    window.dispatchEvent(new Event("scroll"));
    await frame();
  });
}

beforeEach(() => {
  scrollY = 0;
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useScrollCollapse", () => {
  it("初始为展开", () => {
    const { result } = renderHook(() => useScrollCollapse());
    expect(result.current[0]).toBe(false);
  });

  it("连续向下滚超过阈值 → 收缩；向上滚超过阈值 → 展开", async () => {
    const { result } = renderHook(() => useScrollCollapse());
    await scrollTo(20);
    expect(result.current[0]).toBe(false); // 20px < 阈值
    await scrollTo(70);
    expect(result.current[0]).toBe(true);
    await scrollTo(90);
    expect(result.current[0]).toBe(true);
    await scrollTo(60);
    expect(result.current[0]).toBe(true); // 向上只滚了 10px
    await scrollTo(20);
    expect(result.current[0]).toBe(false); // 累计向上 50px
  });

  it("阈值可配置", async () => {
    const { result } = renderHook(() => useScrollCollapse({ threshold: 100 }));
    await scrollTo(50);
    await scrollTo(90);
    expect(result.current[0]).toBe(false);
    await scrollTo(140);
    expect(result.current[0]).toBe(true);
  });

  it("来回抖动不切换（方向反转重新累计）", async () => {
    const { result } = renderHook(() => useScrollCollapse());
    // 每一步都不超过阈值（32px），且方向来回反转
    for (const y of [30, 20, 45, 30, 55, 40]) {
      await scrollTo(y);
    }
    expect(result.current[0]).toBe(false);
  });

  it("回到顶部附近强制展开", async () => {
    const { result } = renderHook(() => useScrollCollapse());
    await scrollTo(40);
    await scrollTo(80);
    expect(result.current[0]).toBe(true);
    await scrollTo(10);
    expect(result.current[0]).toBe(false);
  });

  it("同一帧内的多次滚动事件合并成一次计算", async () => {
    const { result } = renderHook(() => useScrollCollapse());
    await act(async () => {
      scrollY = 40;
      window.dispatchEvent(new Event("scroll"));
      scrollY = 200;
      window.dispatchEvent(new Event("scroll"));
      await frame();
    });
    expect(result.current[0]).toBe(true);
  });

  it("resetKey 变化回到展开态", async () => {
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useScrollCollapse({ resetKey: key }),
      { initialProps: { key: "/a" } },
    );
    await scrollTo(40);
    await scrollTo(80);
    expect(result.current[0]).toBe(true);
    rerender({ key: "/b" });
    expect(result.current[0]).toBe(false);
  });

  it("enabled=false 时不监听滚动，恒为展开", async () => {
    const { result, rerender } = renderHook(
      ({ on }: { on: boolean }) => useScrollCollapse({ enabled: on }),
      { initialProps: { on: false } },
    );
    await scrollTo(200);
    expect(result.current[0]).toBe(false);
    rerender({ on: true });
    await scrollTo(400);
    expect(result.current[0]).toBe(true);
    rerender({ on: false });
    expect(result.current[0]).toBe(false);
  });

  it("手动 setCollapsed：可强制收缩，继续向下滚不会把它改回去", async () => {
    const { result } = renderHook(() => useScrollCollapse());
    act(() => {
      result.current[1](true);
    });
    expect(result.current[0]).toBe(true);
    await scrollTo(100);
    await scrollTo(200);
    expect(result.current[0]).toBe(true);
    act(() => {
      result.current[1](false);
    });
    expect(result.current[0]).toBe(false);
  });

  it("手动收缩后回到顶部附近仍会展开", async () => {
    const { result } = renderHook(() => useScrollCollapse());
    act(() => {
      result.current[1](true);
    });
    await scrollTo(5);
    expect(result.current[0]).toBe(false);
  });

  it("卸载后不再响应滚动，并取消未完成的 rAF", async () => {
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { result, unmount } = renderHook(() => useScrollCollapse());
    act(() => {
      scrollY = 40;
      window.dispatchEvent(new Event("scroll"));
      // rAF 还排着队就卸载
      unmount();
    });
    expect(cancel).toHaveBeenCalled();
    await scrollTo(200);
    expect(result.current[0]).toBe(false);
  });
});
