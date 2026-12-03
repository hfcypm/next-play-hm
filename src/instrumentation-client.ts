/*
 * 客户端 instrumentation（在 hydration 之前执行）：
 * 仅当构建时注入 NEXT_PUBLIC_SENTRY_DSN 才动态加载 SDK（独立分包，未配置零成本）。
 * 错误边界里的异常由 ErrorBoundaryCard 另行 captureException。
 */

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn !== undefined && dsn !== "") {
  void import("@sentry/nextjs").then((Sentry) => {
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
    });
  });
}
