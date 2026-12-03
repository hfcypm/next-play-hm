import { unstable_cache } from "next/cache";
import { lookup } from "node:dns/promises";
import { parseHTML } from "linkedom";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/config/env";
import { BodyTooLargeError, readTextWithCap } from "@/lib/http/read-body";
import { logger } from "@/lib/observability/logger";
import { checkRateLimit, clientIp } from "@/lib/observability/rate-limit";
import { extractReaderNodes, type HtmlDocument, type ReaderNode } from "@/lib/reader/sanitize";
import {
  isBlockedHostname,
  isIpv4,
  isIpv6,
  isPrivateAddress,
  isReaderHostAllowed,
  parseExternalUrl,
  parseHostAllowlist,
} from "@/lib/reader/url-policy";

/*
 * 阅读模式抓取代理：/api/reader?url=<article-url>
 * 服务端抓取文章 HTML → 提炼为白名单节点树后返回（跨域 iframe 无法观测内部滚动，
 * 阅读模式把内容变成自身页面 DOM 后 ScrollBarIndicator 才有真实滚动源）。
 *
 * 安全边界（上一版是「任意 URL 的服务端抓取」，即 SSRF 入口）：
 * 1. 协议 http/https，禁内嵌凭据，禁私网/回环/链路本地/元数据主机名
 * 2. 主机必须在白名单内（READER_ALLOWED_HOSTS），白名单外直接失败 → 客户端回退 iframe
 * 3. DNS 解析结果逐个校验，任何非公网地址即拒绝（防 DNS rebinding 指向内网）
 * 4. 手动跟随重定向（最多 5 跳），每一跳重新过 1~3
 * 5. 流式读取，字节数超限立即中止（不是读完再判断）
 * 6. 限流（尽力而为）
 *
 * 性能：文章内容是静态的，按 URL 走 unstable_cache（默认 1 小时，跨部署持久），
 * 同一篇文章只回源一次；抓取/提炼失败不写缓存，上游恢复后自愈。
 */

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_REDIRECTS = 5;
const READER_TAG = "reader";

class ReaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReaderError";
  }
}

/** 校验主机名解析出的全部地址均为公网（IP 字面量已在 isBlockedHostname 里判过） */
async function assertPublicHost(hostname: string): Promise<void> {
  if (isBlockedHostname(hostname)) {
    throw new ReaderError(`blocked host: ${hostname}`);
  }
  if (isIpv4(hostname) || isIpv6(hostname)) {
    return; // 公网 IP 字面量
  }
  let records: { address: string }[];
  try {
    records = await lookup(hostname, { all: true });
  } catch {
    throw new ReaderError(`dns lookup failed: ${hostname}`);
  }
  if (records.length === 0 || records.some((record) => isPrivateAddress(record.address))) {
    throw new ReaderError(`host resolves to a non-public address: ${hostname}`);
  }
}

async function fetchHtml(
  target: URL,
  allowlist: readonly string[],
): Promise<{ html: string; finalUrl: string }> {
  const deadline = Date.now() + env.READER_TIMEOUT_MS;
  let current = target;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicHost(current.hostname);
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new ReaderError("timeout");
    }

    const response = await fetch(current, {
      headers: {
        // 浏览器 UA + 同源 Referer：通过常见站点的基础反爬
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        referer: `${current.protocol}//${current.host}/`,
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(remaining),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (location === null) {
        throw new ReaderError("redirect without location");
      }
      const next = parseExternalUrl(new URL(location, current).toString());
      if (next === null || !isReaderHostAllowed(next.hostname, allowlist)) {
        throw new ReaderError("redirect to a non-allowlisted host");
      }
      current = next;
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new ReaderError(`HTTP ${response.status}`);
    }
    // 非 HTML 文档（如误传 JSON 接口地址）直接判失败，走 iframe 回退
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("html")) {
      await response.body?.cancel();
      throw new ReaderError(`not html: ${contentType}`);
    }
    try {
      const html = await readTextWithCap(response, env.READER_MAX_HTML_BYTES);
      return { html, finalUrl: current.toString() };
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        throw new ReaderError("document too large");
      }
      throw error;
    }
  }

  throw new ReaderError("too many redirects");
}

async function loadReaderNodes(url: string): Promise<ReaderNode[]> {
  const target = parseExternalUrl(url);
  if (target === null) {
    throw new ReaderError("invalid url");
  }
  const allowlist = parseHostAllowlist(env.READER_ALLOWED_HOSTS);
  if (!isReaderHostAllowed(target.hostname, allowlist)) {
    throw new ReaderError(`host not allowlisted: ${target.hostname}`);
  }
  const { html, finalUrl } = await fetchHtml(target, allowlist);
  const { document } = parseHTML(html);
  const nodes = extractReaderNodes(document as unknown as HtmlDocument, finalUrl);
  if (nodes === null) {
    throw new ReaderError("content too short");
  }
  return nodes;
}

/** 按 URL 缓存（unstable_cache 只存成功结果；失败抛错不落缓存） */
function getCachedReaderNodes(url: string): Promise<ReaderNode[]> {
  return unstable_cache(() => loadReaderNodes(url), ["reader", url], {
    revalidate: env.READER_CACHE_TTL_SECONDS,
    tags: [READER_TAG],
  })();
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const started = Date.now();
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const raw = request.nextUrl.searchParams.get("url") ?? "";
  const target = parseExternalUrl(raw);
  if (target === null) {
    return NextResponse.json(
      { ok: false, error: "invalid url" },
      { status: 400, headers: { "x-request-id": requestId } },
    );
  }

  const ip = clientIp(request.headers);
  if (ip !== null) {
    const limit = await checkRateLimit(
      `reader:${ip}`,
      env.RATE_LIMIT_MAX_REQUESTS,
      env.RATE_LIMIT_WINDOW_MS,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, error: "rate limited" },
        {
          status: 429,
          headers: { "retry-after": String(limit.retryAfterSeconds), "x-request-id": requestId },
        },
      );
    }
  }

  try {
    const nodes = await getCachedReaderNodes(target.toString());
    logger.info("reader.ok", {
      requestId,
      host: target.hostname,
      nodes: nodes.length,
      totalMs: Date.now() - started,
    });
    return NextResponse.json(
      { ok: true, nodes },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // 失败是预期路径（客户端回退 iframe），返回 200 + ok:false，不在浏览器控制台留噪
    logger.warn("reader.fail", {
      requestId,
      host: target.hostname,
      message,
      totalMs: Date.now() - started,
    });
    return NextResponse.json(
      { ok: false, error: message },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  }
}
