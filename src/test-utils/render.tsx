import { act, render, type RenderOptions, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";

/*
 * 测试渲染助手：把 RTL 的 render / 交互包进「被 await 的 act」。
 *
 * React 19.3 里，组件用 use(promise) 挂起后，Suspense 边界的重试依赖 act 队列；
 * RTL 默认的同步 render 不 await act，边界会永远停在 fallback（即使 promise 已 resolve）。
 * 因此凡是渲染 / 切换到含 use(promise) 的组件，都必须 `await act(async () => { … })`。
 *
 * 仅供测试文件使用（由各测试文件自己的 `// @vitest-environment happy-dom` 决定环境）。
 */

export async function renderAsync(
  ui: ReactElement,
  options?: RenderOptions,
): Promise<RenderResult> {
  let result: RenderResult | undefined;
  await act(async () => {
    result = render(ui, options);
  });
  if (result === undefined) {
    throw new Error("render 未执行");
  }
  return result;
}

/** 把一次交互（点击 / 键盘）包进被 await 的 act */
export async function actAsync(interaction: () => void): Promise<void> {
  await act(async () => {
    interaction();
  });
}
