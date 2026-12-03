"use client";

import { ErrorBoundaryCard } from "@/components/wan/error-boundary-card";

/*
 * (main) 组错误边界：错误只替换内容区，底栏 / 顶栏 / 侧栏保持挂载，
 * 用户仍能直接切到其他页签（根级 error.tsx 会把整个外壳一起替换掉）。
 */
export default function MainError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorBoundaryCard error={error} reset={reset} className="pb-24" />;
}
