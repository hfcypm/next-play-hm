import { describe, expect, it } from "vitest";
import { BodyTooLargeError, readStreamTextWithCap, readTextWithCap } from "./read-body";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(new TextEncoder().encode(chunk));
      }
      controller.close();
    },
  });
}

describe("readTextWithCap", () => {
  it("正常读取", async () => {
    const response = new Response("你好，世界", { headers: { "content-type": "text/html" } });
    await expect(readTextWithCap(response, 1024)).resolves.toBe("你好，世界");
  });

  it("Content-Length 超限 → 立即拒绝，不读正文", async () => {
    const response = new Response("0123456789", {
      headers: { "content-type": "text/plain", "content-length": "10" },
    });
    await expect(readTextWithCap(response, 5)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("流式累计超限（无 Content-Length）→ 中止读取", async () => {
    const response = new Response(streamOf(["a".repeat(60), "b".repeat(60)]));
    await expect(readTextWithCap(response, 100)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("GBK 中文站点按 charset 解码", async () => {
    // "中文" 的 GBK 编码
    const response = new Response(Buffer.from([0xd6, 0xd0, 0xce, 0xc4]), {
      headers: { "content-type": "text/html; charset=GBK" },
    });
    await expect(readTextWithCap(response, 1024)).resolves.toBe("中文");
  });

  it("空流 → 空串", async () => {
    await expect(readStreamTextWithCap(null, 10)).resolves.toBe("");
  });
});
