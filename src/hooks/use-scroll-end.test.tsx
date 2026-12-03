// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScrollEnd } from "./use-scroll-end";

/*
 * 触底哨兵回归：哨兵元素卸载再挂载（loading/error 态切换）后必须重新 observe。
 * 上一版用 useRef + 只依赖 enabled 的 effect，enabled 不变时新节点永远失联。
 */

type Callback = (entries: { isIntersecting: boolean }[]) => void;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];

  readonly observed: Element[] = [];
  disconnected = false;

  constructor(private readonly callback: Callback) {
    MockIntersectionObserver.instances.push(this);
  }

  observe(element: Element): void {
    this.observed.push(element);
  }

  unobserve(): void {}

  disconnect(): void {
    this.disconnected = true;
    this.observed.length = 0;
  }

  trigger(): void {
    this.callback([{ isIntersecting: true }]);
  }
}

function Harness({
  enabled,
  show,
  onLoadMore,
}: {
  enabled: boolean;
  show: boolean;
  onLoadMore: () => void;
}) {
  const sentinelRef = useScrollEnd(onLoadMore, enabled);
  return show ? <div data-testid="sentinel" ref={sentinelRef} /> : null;
}

beforeEach(() => {
  MockIntersectionObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useScrollEnd", () => {
  it("enabled → 观察哨兵；进入视口触发一次", () => {
    const onLoadMore = vi.fn();
    render(<Harness enabled show onLoadMore={onLoadMore} />);

    const observer = MockIntersectionObserver.instances[0];
    expect(observer?.observed).toEqual([screen.getByTestId("sentinel")]);
    act(() => observer?.trigger());
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("disabled → 不创建观察器", () => {
    render(<Harness enabled={false} show onLoadMore={vi.fn()} />);
    expect(MockIntersectionObserver.instances).toHaveLength(0);
  });

  it("哨兵卸载再挂载（enabled 不变）→ 重新 observe 新节点", () => {
    const onLoadMore = vi.fn();
    const { rerender } = render(<Harness enabled show onLoadMore={onLoadMore} />);
    const first = MockIntersectionObserver.instances[0];

    rerender(<Harness enabled show={false} onLoadMore={onLoadMore} />);
    expect(first?.disconnected).toBe(true);

    rerender(<Harness enabled show onLoadMore={onLoadMore} />);
    const second = MockIntersectionObserver.instances[1];
    expect(second).toBeDefined();
    expect(second?.observed).toEqual([screen.getByTestId("sentinel")]);

    act(() => second?.trigger());
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("回调换新引用 → 不重建观察器，但触发时用的是最新回调", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Harness enabled show onLoadMore={first} />);
    const observer = MockIntersectionObserver.instances[0];

    rerender(<Harness enabled show onLoadMore={second} />);
    expect(MockIntersectionObserver.instances).toHaveLength(1);

    act(() => observer?.trigger());
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
