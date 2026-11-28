import { NextResponse, type NextRequest } from "next/server";

/*
 * 阅读模式抓取代理：/api/reader?url=<article-url>
 * 服务端抓取文章 HTML（跨域 iframe 无法观测内部滚动，阅读模式把内容
 * 变成自身页面 DOM 后 ScrollBarIndicator 才有真实滚动源）。
 * 浏览器 UA + Referer 伪装以通过常见站点的基础反爬；失败由调用方回退 iframe。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_HTML_BYTES = 3_000_000;
const FETCH_TIMEOUT_MS = 15000;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const raw = request.nextUrl.searchParams.get("url") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid url" });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return NextResponse.json({ ok: false, error: "invalid protocol" });
  }

  try {
    const response = await fetch(target, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        "referer": `${target.protocol}//${target.host}/`,
      },
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return NextResponse.json({ ok: false, error: `HTTP ${response.status}` });
    }
    // 非 HTML 文档（如误传 JSON 接口地址）直接判失败，走 iframe 回退
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("html")) {
      return NextResponse.json({ ok: false, error: `not html: ${contentType}` });
    }
    const html = await response.text();
    if (html.length > MAX_HTML_BYTES) {
      return NextResponse.json({ ok: false, error: "document too large" });
    }
    return NextResponse.json({ ok: true, html });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
