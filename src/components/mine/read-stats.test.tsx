// @vitest-environment happy-dom
import { cleanup, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import messages from "@/i18n/messages/zh";
import { clearVisits, HISTORY_STORAGE_KEY, recordVisit, type HistoryEntry } from "@/lib/history";
import { actAsync, renderAsync } from "@/test-utils/render";
import { ReadStatsCard } from "./read-stats";

/*
 * 阅读统计卡回归（纯本地数据，不走 SSR）：
 * - 没有足迹时整块不渲染；服务端 / 水合首帧没有 localStorage → 先画骨架
 * - 今日 / 近 7 天篇数与柱状图按 anchorMs 分日（与积分概览同一套规则）
 * - 订阅同一份足迹：详情页新记一条、清空记录，统计跟着变
 */

// 2026-12-03 10:00 +08:00
const ANCHOR = Date.UTC(2026, 11, 3, 2, 0, 0);

function seed(entries: HistoryEntry[]) {
  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
}

function renderCard(anchorMs = ANCHOR) {
  return renderAsync(
    <NextIntlClientProvider locale="zh" messages={messages}>
      <ReadStatsCard anchorMs={anchorMs} />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearVisits();
});

afterEach(() => {
  cleanup();
});

describe("ReadStatsCard", () => {
  it("没有足迹：整块不渲染（空白的统计卡只是噪音）", async () => {
    const { container } = await renderCard();
    expect(container.textContent).toBe("");
    expect(screen.queryByText(messages.mine.readTitle)).toBeNull();
  });

  it("有足迹：今日 / 近 7 天篇数 + 逐日柱状图（窗口外的记录不计）", async () => {
    seed([
      { link: "https://a.com/1", title: "一", visitedAt: Date.UTC(2026, 11, 3, 1, 0) },
      { link: "https://a.com/2", title: "二", visitedAt: Date.UTC(2026, 11, 3, 3, 0) },
      // 2026-12-03 00:30 +08:00 = 前一天 16:30 UTC → 算 12-03
      { link: "https://a.com/3", title: "三", visitedAt: Date.UTC(2026, 11, 2, 16, 30) },
      { link: "https://a.com/4", title: "四", visitedAt: Date.UTC(2026, 11, 1, 3, 0) },
      // 窗口外（11-20）
      { link: "https://a.com/5", title: "五", visitedAt: Date.UTC(2026, 10, 20, 3, 0) },
    ]);
    await renderCard();

    expect(screen.getByText(messages.mine.readTitle)).toBeTruthy();
    expect(screen.getByText(messages.mine.readToday.replace("{count}", "3"))).toBeTruthy();
    expect(screen.getByText(messages.mine.readWeek.replace("{count}", "4"))).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "11-27 0，11-28 0，11-29 0，11-30 0，12-01 1，12-02 0，12-03 3",
    );
  });

  it("订阅同一份足迹：详情页新记一条、清空记录，统计跟着变", async () => {
    const now = Date.now();
    seed([{ link: "https://a.com/1", title: "一", visitedAt: now - 60_000 }]);
    const { container } = await renderCard(now);
    expect(screen.getByText(messages.mine.readToday.replace("{count}", "1"))).toBeTruthy();

    await actAsync(() => recordVisit("https://a.com/2", "二"));
    expect(screen.getByText(messages.mine.readToday.replace("{count}", "2"))).toBeTruthy();

    await actAsync(() => clearVisits());
    expect(container.textContent).toBe("");
  });
});
