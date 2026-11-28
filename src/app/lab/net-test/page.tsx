"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/wan/glass-card";
import { LabShell } from "@/components/lab/lab-shell";
import { cn } from "@/lib/utils";

/*
 * 网络测试页：复刻鸿蒙 NetTest ——
 * 三种用法覆盖客户端主要 API 面：GET 原始响应（状态码/耗时/body）、
 * GET 泛型解析（url/origin）、POST JSON；错误统一展示。
 * httpbin 请求经 /api/httpbin 代理（浏览器直连会有 CORS/隐私问题）。
 */

interface HttpBinEcho {
  url: string;
  origin: string;
}

export default function NetTestPage() {
  const [result, setResult] = useState("点击按钮发起请求");
  const [loading, setLoading] = useState(false);

  const run = async (kind: "get" | "getTyped" | "post") => {
    setLoading(true);
    setResult("请求中…");
    const started = Date.now();
    try {
      if (kind === "get") {
        const response = await fetch(
          "/api/httpbin/get?platform=Web&module=next-play",
          { cache: "no-store" }
        );
        const body = await response.text();
        setResult(
          `状态码: ${response.status}  耗时: ${Date.now() - started}ms\n\n${body}`
        );
      } else if (kind === "getTyped") {
        const response = await fetch("/api/httpbin/get?q=test", { cache: "no-store" });
        const parsed = (await response.json()) as HttpBinEcho;
        setResult(
          `泛型解析成功\nurl: ${parsed.url}\norigin: ${parsed.origin}`
        );
      } else {
        const response = await fetch("/api/httpbin/post", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Wendell", framework: "next-play" }),
          cache: "no-store",
        });
        const body = await response.text();
        setResult(
          `状态码: ${response.status}  耗时: ${Date.now() - started}ms\n\n${body}`
        );
      }
    } catch (error) {
      setResult(`请求失败\n${error instanceof Error ? error.toString() : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LabShell title="网络请求框架测试">
      <GlassCard className="space-y-3 p-5">
        <Button
          onClick={() => void run("get")}
          className="w-full cursor-pointer"
          disabled={loading}
        >
          GET 原始响应
        </Button>
        <Button
          onClick={() => void run("getTyped")}
          className="w-full cursor-pointer"
          disabled={loading}
        >
          GET 泛型解析
        </Button>
        <Button
          onClick={() => void run("post")}
          className="w-full cursor-pointer"
          disabled={loading}
        >
          POST JSON
        </Button>

        {loading ? (
          <div className="flex justify-center">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-pal-card-border border-t-pal-accent" />
          </div>
        ) : null}

        <pre
          className={cn(
            "max-h-80 min-h-24 overflow-auto rounded-lg bg-[#F5F5F5] p-3 text-xs leading-relaxed",
            "text-gray-600 whitespace-pre-wrap break-all dark:bg-white/5 dark:text-pal-text-secondary"
          )}
        >
          {result}
        </pre>
      </GlassCard>
    </LabShell>
  );
}
