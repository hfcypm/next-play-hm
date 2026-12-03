import { expect, test } from "@playwright/test";

/*
 * 冒烟用例（4 条）：
 * 1. 健康检查可用
 * 2. 首页外壳（五个 Tab）渲染
 * 3. proxy 下发的安全响应头：nonce CSP（Report-Only）+ x-request-id；API 路由不下发 CSP
 * 4. 切到「我的」页：标题渲染，登录态三态之一出现（未登录 / 错误 / 骨架都算通过）
 */

test("健康检查返回 ok", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  await expect(response.json()).resolves.toMatchObject({ status: "ok" });
});

test("首页渲染五个 Tab", async ({ page }) => {
  await page.goto("/");
  // 底栏 / 侧栏 / 顶栏三种形态只显示一种，所以用「可见」断言而不是 count
  for (const label of ["博文", "项目", "公众号", "体系", "我"]) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(page).toHaveTitle(/博文/);
});

test("页面响应带 nonce CSP（Report-Only）与 request-id；API 不带 CSP", async ({
  page,
  request,
}) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const headers = response?.headers() ?? {};

  const csp = headers["content-security-policy-report-only"];
  expect(csp, "proxy 应下发 Report-Only CSP").toBeTruthy();
  expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'self'");
  expect(csp).toContain("report-uri /api/csp-report");
  expect(headers["content-security-policy"], "灰度期不应同时下发 enforce 头").toBeUndefined();
  expect(headers["x-request-id"]).toBeTruthy();

  // 页面里每个 <script> 都必须带 nonce（next-themes 的防闪烁脚本最容易漏）
  // 注意用 IDL 属性 script.nonce：浏览器加载后会隐藏 content attribute，getAttribute 读不到
  const allNonced = await page.evaluate(() =>
    [...document.scripts].every((script) => (script.nonce ?? "").length > 0),
  );
  expect(allNonced).toBe(true);

  const api = await request.get("/api/health");
  expect(api.headers()["content-security-policy-report-only"]).toBeUndefined();
  expect(api.headers()["x-request-id"]).toBeTruthy();
});

test("我的页：标题与登录态区域渲染", async ({ page }) => {
  await page.goto("/mine");
  await expect(page.getByText("我的", { exact: true }).first()).toBeVisible();
  // 登录态三态：骨架 / 未登录 / 加载失败 —— 任一出现即认为页面可用
  await expect(
    page
      .getByTestId("user-card-skeleton")
      .or(page.getByText("未登录"))
      .or(page.getByRole("alert"))
      .first(),
  ).toBeVisible();
});
