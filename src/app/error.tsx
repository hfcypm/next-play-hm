"use client";

import { ErrorBoundaryCard } from "@/components/wan/error-boundary-card";

/*
 * 根级路由段错误边界：任何未捕获的渲染/数据异常落到这里（替换整页，含导航外壳）。
 * (main) 组内另有自己的 error.tsx，页签页出错时导航外壳保持不动。
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorBoundaryCard error={error} reset={reset} />;
}
