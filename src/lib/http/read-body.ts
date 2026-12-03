/*
 * 带上限的流式文本读取（仅服务端）。
 * 代理（请求体 + 上游响应体）与阅读器（第三方 HTML）都要「边读边计字节」：
 * Content-Length 只作快速拒绝，真正的兜底是流式累计 —— 超限立即 cancel，
 * 不把整段内容读进内存（上一版 reader 是全文读完后才判断 3MB）。
 */

export class BodyTooLargeError extends Error {
  readonly limit: number;

  constructor(limit: number) {
    super(`body exceeds ${limit} bytes`);
    this.name = "BodyTooLargeError";
    this.limit = limit;
  }
}

/** 读取流文本并在超过 maxBytes 时中止；charset 缺省 UTF-8，支持 GB 系中文站点 */
export async function readStreamTextWithCap(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  contentType: string | null = null,
): Promise<string> {
  if (stream === null) {
    return "";
  }
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new BodyTooLargeError(maxBytes);
    }
    chunks.push(value);
  }
  return new TextDecoder(charsetOf(contentType)).decode(Buffer.concat(chunks));
}

/** 读取响应体文本（先看 Content-Length 快速拒绝，再流式兜底） */
export async function readTextWithCap(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel();
    throw new BodyTooLargeError(maxBytes);
  }
  return readStreamTextWithCap(response.body, maxBytes, response.headers.get("content-type"));
}

/** 从 content-type 提取字符集；仅识别 UTF-8 与 GB 系（GBK/GB2312/GB18030） */
function charsetOf(contentType: string | null): string {
  const match = /charset\s*=\s*"?([\w-]+)"?/i.exec(contentType ?? "");
  const charset = match?.[1]?.toLowerCase() ?? "utf-8";
  if (charset === "gbk" || charset === "gb2312" || charset === "gb18030") {
    return "gb18030";
  }
  return "utf-8";
}
