import * as Sentry from "@sentry/nextjs";

/*
 * Sentry（服务端）：仅在配置了 SENTRY_DSN 时由 instrumentation.ts 动态加载，
 * 未配置时 SDK 根本不进内存 —— 学习项目不强制接入 APM，但留好标准接入口。
 */

let initialized = false;

export function initSentryServer(): void {
  const dsn = process.env.SENTRY_DSN;
  if (initialized || dsn === undefined || dsn === "") {
    return;
  }
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    // Sentry v11 默认不上报 IP / cookie 等 PII，无需 sendDefaultPii
    tracesSampleRate: 0.1,
  });
  initialized = true;
}

export function captureServerError(error: unknown, context: Record<string, unknown>): void {
  if (!initialized) {
    return;
  }
  Sentry.captureException(error, { extra: context });
}
