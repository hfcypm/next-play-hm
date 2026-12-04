// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SegmentedTabs } from "./segmented-tabs";

/*
 * 分段控件回归：tablist / tab 语义、roving tabindex、左右方向键循环切换并移动焦点。
 */

const TABS = [
  { key: "a", label: "甲" },
  { key: "b", label: "乙" },
  { key: "c", label: "丙" },
] as const;

function Harness({ initial = "a" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <SegmentedTabs tabs={TABS} value={value} onChange={setValue} />;
}

afterEach(() => {
  cleanup();
});

describe("SegmentedTabs", () => {
  it("tablist / tab 语义与选中态", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist")).toBeTruthy();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["甲", "乙", "丙"]);
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    // roving tabindex：只有选中的 tab 可 Tab 聚焦
    expect(tabs.map((tab) => tab.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    // 面板关联
    expect(tabs[0]?.getAttribute("aria-controls")).toBe("mine-panel-a");
    expect(tabs[0]?.id).toBe("mine-tab-a");
  });

  it("点击切换选中项", () => {
    render(<Harness />);
    fireEvent.click(screen.getByText("乙"));
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "false",
      "true",
      "false",
    ]);
  });

  it("左右方向键循环切换并移动焦点", () => {
    render(<Harness />);
    const tablist = screen.getByRole("tablist");
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("乙");
    expect(document.activeElement?.textContent).toBe("乙");

    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    // 末位再向右 → 回到首位
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("甲");
    expect(document.activeElement?.textContent).toBe("甲");

    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    // 首位再向左 → 跳到末位
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("丙");
    expect(document.activeElement?.textContent).toBe("丙");
  });

  it("其它按键不切换", () => {
    render(<Harness />);
    const tablist = screen.getByRole("tablist");
    fireEvent.keyDown(tablist, { key: "ArrowUp" });
    fireEvent.keyDown(tablist, { key: "Home" });
    fireEvent.keyDown(tablist, { key: "a" });
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("甲");
  });

  it("value 不在 tabs 里：滑块回落首位，不抛错", () => {
    render(<Harness initial="zzz" />);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.queryByRole("tab", { selected: true })).toBeNull();
  });

  it("空 tabs：不渲染任何 tab", () => {
    render(<SegmentedTabs tabs={[]} value="" onChange={vi.fn()} />);
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
  });
});
