import type { Instrumentation } from "next";
import { errorSummary, logger } from "@/lib/observability/logger";

/*
 * 服务端 instrumentation（Next 启动时调用一次）：
 * - register：按需初始化 Sentry（未配 SENTRY_DSN 则 SDK 不加载）
 * - onRequestError：所有未被路由捕获的服务端错误统一打结构化日志 + 上报，
 *   补上「零日志」的最后一块缺口（此前只有 error.tsx 把 digest 显示给用户）
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  if (process.env.SENTRY_DSN === undefined || process.env.SENTRY_DSN === "") {
    return;
  }
  const { initSentryServer } = await import("@/lib/observability/sentry");
  initSentryServer();
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // 不记录 headers（可能含 cookie）与请求体
  logger.error("server.request_error", {
    ...errorSummary(error),
    method: request.method,
    path: request.path,
    routerKind: context.routerKind,
    routePath: context.routePath,
    routeType: context.routeType,
    renderSource: context.renderSource,
    revalidateReason: context.revalidateReason,
  });
  if (process.env.SENTRY_DSN !== undefined && process.env.SENTRY_DSN !== "") {
    const { captureServerError } = await import("@/lib/observability/sentry");
    captureServerError(error, { method: request.method, path: request.path, ...context });
  }
};
