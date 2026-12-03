import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    // 默认 node 环境（服务端模块 / Route Handler）；组件与 DOM 相关的用例用
    // 文件头部的 `// @vitest-environment happy-dom` 单独切换
    environment: "node",
    env: {
      // 测试里关闭限流与日志噪声；重试退避压到 0 让重试用例瞬间完成
      RATE_LIMIT_MAX_REQUESTS: "0",
      LOG_LEVEL: "silent",
      WAN_RETRY_BASE_DELAY_MS: "0",
      WAN_RETRY_JITTER_MS: "0",
    },
    onConsoleLog(log) {
      // happy-dom 对 iframe 导航等未实现能力只打印噪声，与断言无关，过滤掉保持输出干净
      return !log.includes("Not implemented:");
    },
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov"],
      // 只统计有测试价值的核心层：数据访问 / 代理 / 阅读器 / 防护 / hooks
      include: ["src/lib/**/*.ts", "src/app/api/**/*.ts", "src/hooks/**/*.ts", "src/proxy.ts"],
      exclude: ["**/*.test.*"],
      thresholds: {
        // 核心链路（代理、会话、请求内核、净化、URL 策略）不允许掉覆盖；
        // 阈值按当前实测值留 3~8 个点余量：既拦住退化，又不会因一次小重构就红
        "src/lib/wan/**": { statements: 90, branches: 80, functions: 90, lines: 90 },
        "src/lib/reader/**": { statements: 85, branches: 75, functions: 85, lines: 85 },
        "src/lib/api/**": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/lib/security/**": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/lib/observability/**": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/app/api/**": { statements: 85, branches: 75, functions: 85, lines: 85 },
        "src/hooks/**": { statements: 85, branches: 75, functions: 85, lines: 85 },
        "src/proxy.ts": { statements: 95, branches: 90, functions: 95, lines: 95 },
      },
    },
  },
});
