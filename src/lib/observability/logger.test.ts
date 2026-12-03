import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorSummary, logger } from "./logger";

/*
 * 结构化日志回归：单行 JSON、级别过滤、warn/error 走 stderr。
 * 「不记录凭据」由调用方保证（logger 不做裁剪），这里锁定输出形状。
 */

let log: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  error = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function lastJson(spy: typeof log): Record<string, unknown> {
  const line = spy.mock.calls.at(-1)?.[0];
  return JSON.parse(String(line)) as Record<string, unknown>;
}

describe("logger", () => {
  it("info → stdout 单行 JSON，含 ts / level / event 与字段", () => {
    vi.stubEnv("LOG_LEVEL", "info");
    logger.info("wan.proxy", { requestId: "r1", upstreamMs: 12 });
    expect(error).not.toHaveBeenCalled();
    expect(lastJson(log)).toMatchObject({
      level: "info",
      event: "wan.proxy",
      requestId: "r1",
      upstreamMs: 12,
    });
    expect(typeof lastJson(log).ts).toBe("string");
  });

  it("warn / error → stderr", () => {
    vi.stubEnv("LOG_LEVEL", "info");
    logger.warn("wan.proxy.blocked", { path: "/admin" });
    expect(lastJson(error)).toMatchObject({ level: "warn", event: "wan.proxy.blocked" });
    logger.error("server.request_error", { digest: "abc" });
    expect(lastJson(error)).toMatchObject({ level: "error", digest: "abc" });
    expect(log).not.toHaveBeenCalled();
  });

  it("级别过滤：低于当前级别的日志不输出", () => {
    vi.stubEnv("LOG_LEVEL", "warn");
    logger.debug("d");
    logger.info("i");
    expect(log).not.toHaveBeenCalled();
    logger.warn("w");
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("silent：全部静默", () => {
    vi.stubEnv("LOG_LEVEL", "silent");
    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("未知 LOG_LEVEL → 回落到 info", () => {
    vi.stubEnv("LOG_LEVEL", "verbose");
    logger.info("i");
    expect(log).toHaveBeenCalledTimes(1);
    logger.debug("d");
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe("errorSummary", () => {
  it("Error → message / name / digest（不泄漏堆栈）", () => {
    const err = Object.assign(new Error("boom"), { name: "TypeError", digest: "d-1" });
    expect(errorSummary(err)).toEqual({ message: "boom", name: "TypeError", digest: "d-1" });
    expect(JSON.stringify(errorSummary(err))).not.toContain("at ");
  });

  it("非 Error → String()", () => {
    expect(errorSummary("oops")).toEqual({ message: "oops" });
    expect(errorSummary(42)).toEqual({ message: "42" });
  });
});
