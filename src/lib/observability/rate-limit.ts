/*
 * 限流：固定窗口计数。
 *
 * 两级后端，调用方无感：
 * 1. 配置了 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN → 走 Upstash Redis REST
 *    （一条 pipeline：INCR + PTTL + EXPIRE NX），所有实例 / 所有区域共享同一窗口，
 *    横向扩容或多区域部署时计数仍然正确。
 * 2. 未配置 → 退回单实例内存桶。Serverless 下每个实例各有一份内存，冷启动即清零，
 *    它只能挡住「单实例突发洪泛」，不能替代分布式限流；真正的防护仍应在边缘层
 *    （Vercel WAF / Cloudflare）。
 *
 * 共同约定：拿不到客户端 IP 时宁可放行（fail-open），也不把所有人压进同一个桶；
 * Redis 不可达 / 超时也退回内存桶（限流是可用性保护，不能反过来拖垮主链路）。
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** 桶数量上限：超出时先清过期项，再清最早项，防止内存无限增长 */
const MAX_BUCKETS = 5000;

/** Redis 调用的硬超时：限流不能给主链路增加超过 1s 的延迟 */
const REDIS_TIMEOUT_MS = 1000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** 距窗口重置的秒数（向上取整，最小 1）；放行时为 0 */
  retryAfterSeconds: number;
}

const OPEN: RateLimitResult = {
  allowed: true,
  remaining: Number.POSITIVE_INFINITY,
  retryAfterSeconds: 0,
};

function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
  while (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next();
    if (oldest.done === true) {
      break;
    }
    buckets.delete(oldest.value);
  }
}

function checkLocal(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  if (buckets.size >= MAX_BUCKETS) {
    prune(now);
  }
  const existing = buckets.get(key);
  if (existing === undefined || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Upstash Redis REST 计数；任何异常都返回 null 交由内存桶兜底。
 * key 统一加 `rl:` 前缀，避免与应用里其它 Redis key 冲突。
 */
async function checkRedis(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult | null> {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (baseUrl === undefined || baseUrl === "" || token === undefined || token === "") {
    return null;
  }
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", `rl:${key}`],
        ["PTTL", `rl:${key}`],
        ["EXPIRE", `rl:${key}`, windowSeconds, "NX"],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as { result?: unknown };
    const result = Array.isArray(payload.result) ? payload.result : null;
    const count: unknown = result?.[0];
    const pttl: unknown = result?.[1];
    if (typeof count !== "number") {
      return null;
    }
    const ttlMs = typeof pttl === "number" && pttl > 0 ? pttl : windowMs;
    const allowed = count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(ttlMs / 1000)),
    };
  } catch {
    return null;
  }
}

/** 固定窗口计数；limit <= 0 表示关闭限流 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  if (limit <= 0) {
    return OPEN;
  }
  const shared = await checkRedis(key, limit, windowMs);
  return shared ?? checkLocal(key, limit, windowMs);
}

/** 取客户端 IP（取 x-forwarded-for 首跳）；无法判定时返回 null（调用方应放行） */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded !== null) {
    const first = forwarded.split(",")[0]?.trim();
    if (first !== undefined && first !== "") {
      return first;
    }
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp !== undefined && realIp !== "") {
    return realIp;
  }
  return null;
}

/** 测试用：清空所有内存桶（Redis 计数由 TTL 自然过期） */
export function resetRateLimits(): void {
  buckets.clear();
}
