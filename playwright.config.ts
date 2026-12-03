import { defineConfig, devices } from "@playwright/test";

/*
 * 冒烟 E2E：跑在真实 Chromium + 真实 `next start` 上，只断言「外壳可用 + 安全响应头生效」，
 * 不依赖 wanandroid 上游（上游不可达时代理返回结构化 wanError，页面显示错误态，外壳照常渲染）。
 *
 * 为什么不用 vitest：jsdom/happy-dom 无法执行 Next 的 RSC 载荷与 nonce 脚本，
 * 也验证不了 proxy 下发的 CSP 响应头。
 */

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI !== undefined ? 1 : 0,
  reporter: process.env.CI !== undefined ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    // 语言走 Accept-Language：zh-CN → 中文文案，断言用中文
    locale: "zh-CN",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run start -- --port ${PORT} --hostname 127.0.0.1`,
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: process.env.CI === undefined,
    timeout: 120_000,
  },
});
