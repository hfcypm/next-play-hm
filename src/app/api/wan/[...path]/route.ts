import { NextResponse, type NextRequest } from "next/server";
import { applyUpstreamCookies, WAN_AUTH_COOKIE } from "@/lib/api/session";
import { WanError } from "@/lib/wan/error";

/*
 * wanandroid 代理：/api/wan/<upstream-path>
 * 复刻鸿蒙 CookieInterceptor 的会话语义：
 * 1. 读取 HttpOnly wan_auth cookie → 作为 Cookie 头转发上游
 * 2. 收集上游 set-cookie → mergeCookies 合并（空值=删除语义）
 * 3. 合并结果回写 wan_auth（HttpOnly），jar 为空则清除
 * 4. 上游 JSON 与业务码原样透传；传输类错误转为结构化 wanError 响应体
 *
 * 表单参数（登录/注册）与 JSON body 均直接透传。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface WanErrorBody {
  wanError: { kind: string; code: number; message: string };
}

function errorResponse(error: WanError): NextResponse<WanErrorBody> {
  return NextResponse.json(
    { wanError: { kind: error.kind, code: error.code, message: error.message } },
    { status: 200 } // 业务/传输错误统一 200，由响应体区分，客户端据此还原 WanError
  );
}

async function handle(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  // /api/wan 之后的部分即上游路径（含查询串透传）
  const upstreamPath = (pathname.replace(/^\/api\/wan/, "") || "/") + search;

  const authCookie = request.cookies.get(WAN_AUTH_COOKIE)?.value;

  let upstreamBody: string | undefined;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    upstreamBody = await request.text();
  } else if (contentType.includes("application/json")) {
    upstreamBody = await request.text();
  }

  const headers: Record<string, string> = {};
  if (authCookie) {
    headers["cookie"] = authCookie;
  }
  if (contentType && upstreamBody !== undefined) {
    headers["content-type"] = contentType;
  }

  try {
    const response = await fetch(
      new URL(upstreamPath, "https://www.wanandroid.com"),
      {
        method: request.method,
        headers,
        body: upstreamBody,
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const setCookies =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [];

    const text = await response.text();

    // cookie 会话推进：合并上游 set-cookie 并回写 HttpOnly cookie
    const merged = applyUpstreamCookies(authCookie, setCookies);
    const nextResponse = new NextResponse(text, {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
    if (merged === null) {
      nextResponse.cookies.delete(WAN_AUTH_COOKIE);
    } else {
      nextResponse.cookies.set(WAN_AUTH_COOKIE, merged, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return nextResponse;
  } catch (error) {
    return errorResponse(WanError.from(error));
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
