/*
 * 结构化日志：单行 JSON → stdout/stderr，交给平台（Vercel Logs / 任意采集器）聚合。
 * - 级别由 LOG_LEVEL 控制（debug | info | warn | error | silent，默认 info）
 * - 严禁记录凭据：cookie、密码、请求体、完整 query 一律不进日志（调用方负责裁剪）
 * - 不依赖 env.ts（zod），以便 instrumentation.ts 在最早时机也能用
 */

export type LogLevel = "debug" | "info" | "warn" | "error" | "silent";

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

function currentLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL?.toLowerCase();
  return raw !== undefined && raw in LEVEL_ORDER ? (raw as LogLevel) : "info";
}

export type LogFields = Record<string, unknown>;

function emit(level: Exclude<LogLevel, "silent">, event: string, fields?: LogFields): void {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[currentLevel()]) {
    return;
  }
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  });
  if (level === "warn" || level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (event: string, fields?: LogFields) => emit("debug", event, fields),
  info: (event: string, fields?: LogFields) => emit("info", event, fields),
  warn: (event: string, fields?: LogFields) => emit("warn", event, fields),
  error: (event: string, fields?: LogFields) => emit("error", event, fields),
};

/** 错误对象 → 可安全序列化的摘要（不泄漏堆栈到 info 级别以外的字段） */
export function errorSummary(error: unknown): { message: string; name?: string; digest?: string } {
  if (error instanceof Error) {
    const digest = (error as Error & { digest?: unknown }).digest;
    return {
      message: error.message,
      name: error.name,
      ...(typeof digest === "string" ? { digest } : {}),
    };
  }
  return { message: String(error) };
}
