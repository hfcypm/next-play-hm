import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, clientIp, resetRateLimits } from "./rate-limit";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  resetRateLimits();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("checkRateLimit（内存桶）", () => {
  it("窗口内计数，超限后拒绝并给出 retry-after", async () => {
    await expect(checkRateLimit("a", 2, 60_000)).resolves.toMatchObject({
      allowed: true,
      remaining: 1,
    });
    await expect(checkRateLimit("a", 2, 60_000)).resolves.toMatchObject({
      allowed: true,
      remaining: 0,
    });
    const blocked = await checkRateLimit("a", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("不同 key 互不影响", async () => {
    await checkRateLimit("a", 1, 60_000);
    await expect(checkRateLimit("b", 1, 60_000)).resolves.toMatchObject({ allowed: true });
    await expect(checkRateLimit("a", 1, 60_000)).resolves.toMatchObject({ allowed: false });
  });

  it("窗口过期后重新计数", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    await expect(checkRateLimit("a", 1, 1000)).resolves.toMatchObject({ allowed: true });
    await expect(checkRateLimit("a", 1, 1000)).resolves.toMatchObject({ allowed: false });
    vi.advanceTimersByTime(1001);
    await expect(checkRateLimit("a", 1, 1000)).resolves.toMatchObject({ allowed: true });
  });

  it("limit <= 0 → 关闭限流，且完全不碰网络", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    for (let i = 0; i < 100; i += 1) {
      await expect(checkRateLimit("a", 0, 60_000)).resolves.toMatchObject({ allowed: true });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("桶数量达到上限且都未过期 → 淘汰最早的桶，内存有硬上限", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    for (let i = 0; i < 5000; i += 1) {
      await checkRateLimit(`k${i}`, 10, 60_000);
    }
    // 第 5001 个 key 触发 prune：没有过期项，只能淘汰最早的
    await expect(checkRateLimit("newest", 10, 60_000)).resolves.toMatchObject({ remaining: 9 });
    // 最早的 k0 已被淘汰 → 重新计数
    await expect(checkRateLimit("k0", 10, 60_000)).resolves.toMatchObject({ remaining: 9 });
    // 每次只淘汰最早的 1 个（不是整片清空）：较新的 k10 仍在，第二次应剩 8
    await expect(checkRateLimit("k10", 10, 60_000)).resolves.toMatchObject({ remaining: 8 });
  });

  it("桶数量达到上限时清理过期项，不会无限增长", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    for (let i = 0; i < 5000; i += 1) {
      await checkRateLimit(`k${i}`, 10, 1000);
    }
    vi.advanceTimersByTime(1001);
    // 触发一次 prune
    await expect(checkRateLimit("fresh", 10, 1000)).resolves.toMatchObject({ allowed: true });
    await expect(checkRateLimit("k0", 10, 1000)).resolves.toMatchObject({ remaining: 9 });
  });
});

describe("checkRateLimit（Upstash Redis：多实例 / 多区域共享）", () => {
  function stubRedis(): void {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example/");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
  }

  function redisResult(count: number, pttl: number): Response {
    return new Response(JSON.stringify({ result: [count, pttl, 1] }), {
      headers: { "content-type": "application/json" },
    });
  }

  it("未配置 → 不发请求，直接走内存桶", async () => {
    await checkRateLimit("a", 1, 60_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("配置后用一条 pipeline（INCR/PTTL/EXPIRE NX）并带鉴权，key 加 rl: 前缀", async () => {
    stubRedis();
    fetchMock.mockResolvedValue(redisResult(1, 59_000));

    await expect(checkRateLimit("wan:203.0.113.7", 2, 60_000)).resolves.toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://redis.example/pipeline");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).authorization).toBe("Bearer token");
    expect(JSON.parse(String(init?.body))).toEqual([
      ["INCR", "rl:wan:203.0.113.7"],
      ["PTTL", "rl:wan:203.0.113.7"],
      ["EXPIRE", "rl:wan:203.0.113.7", 60, "NX"],
    ]);
    // 共享计数生效：内存桶里不应再留痕迹
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("超限 → 拒绝并用 PTTL 给出 retry-after", async () => {
    stubRedis();
    fetchMock.mockResolvedValue(redisResult(3, 12_345));
    await expect(checkRateLimit("a", 2, 60_000)).resolves.toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 13,
    });
  });

  it("PTTL 缺失（-1）→ 退化为整个窗口", async () => {
    stubRedis();
    fetchMock.mockResolvedValue(redisResult(5, -1));
    await expect(checkRateLimit("a", 2, 30_000)).resolves.toMatchObject({
      allowed: false,
      retryAfterSeconds: 30,
    });
  });

  it("Redis 报错 / 超时 / 响应异常 → 退回内存桶（限流不能拖垮主链路）", async () => {
    stubRedis();
    const fallback: [typeof fetchMock, Response | Error][] = [
      [fetchMock, new Response("nope", { status: 500 })],
      [fetchMock, new TypeError("fetch failed")],
      [fetchMock, new Response("not json", { headers: { "content-type": "text/plain" } })],
      [fetchMock, new Response(JSON.stringify({ result: ["x"] }))],
    ];
    for (const [mock, value] of fallback) {
      mock.mockResolvedValueOnce(value as Response);
      await expect(checkRateLimit("a", 1, 60_000)).resolves.toMatchObject({ allowed: true });
      await expect(checkRateLimit("a", 1, 60_000)).resolves.toMatchObject({ allowed: false });
      resetRateLimits();
    }
  });

  it("请求带 1s 硬超时信号", async () => {
    stubRedis();
    fetchMock.mockResolvedValue(redisResult(1, 1000));
    await checkRateLimit("a", 1, 60_000);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("clientIp", () => {
  it("取 x-forwarded-for 首跳", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
  });

  it("回退 x-real-ip", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
  });

  it("都没有 → null（调用方应放行，而不是把所有人压进同一个桶）", () => {
    expect(clientIp(new Headers())).toBeNull();
    expect(clientIp(new Headers({ "x-forwarded-for": " , " }))).toBeNull();
  });
});
