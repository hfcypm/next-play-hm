"use client";

import { useRouter } from "next/navigation";
import { createElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { IcBack, IcMore, IcRefresh } from "@/components/icons/hm-icons";
import { ScrollBarIndicator } from "@/components/wan/scroll-bar-indicator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { recordVisit } from "@/lib/history";
import { ALLOWED_TAGS, type ReaderNode } from "@/lib/reader/sanitize";

/*
 * 文章详情视图（对应鸿蒙 WebDetail + PowerWebView + ScrollBarIndicatorView）：
 * - 阅读模式（默认尝试）：/api/reader 服务端抓取文章 → 白名单净化成节点树 →
 *   渲染为自身页面 DOM，滚动源真实可观测 → ScrollBarIndicator（自绘滚动条 + N% 浮标）
 *   与字号三档（小90/中100/大120，对应 textZoomRatio）均可用
 * - 回退模式：抓取失败 / 主机不在白名单 / 正文过短（CSR 空壳）→ 原 iframe 方案
 *   （内部滚动跨域不可观测，字号菜单自动隐藏）
 * - 顶栏标题下方常驻真实主机名：iframe 里装的是第三方页面，域名必须可见，防钓鱼
 * - 顶栏 56 高：返回圆钮 + 居中标题 + 三圆点磨砂菜单；顶部红色加载进度条
 * - 刷新经 key 重挂载实现，避免 effect 内同步 setState
 */

type DetailMode = "loading" | "reader" | "fallback";

/** 阅读模式请求超时：大于服务端抓取预算（DNS + 15s 抓取 + 解析） */
const READER_TIMEOUT_MS = 30_000;

interface ReaderResult {
  key: number;
  nodes: ReaderNode[];
}

export function WebDetailView({ url, title }: { url: string; title: string }) {
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const [fontRatio, setFontRatio] = useState(100);
  const [reader, setReader] = useState<ReaderResult | null>(null);
  const [failedKey, setFailedKey] = useState<number | null>(null);
  const reload = () => setReloadKey((key) => key + 1);
  const hostname = useMemo(() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  }, [url]);

  // 浏览足迹：进入详情即记一条（本地 localStorage，同链接去重置顶；「我的」页「足迹」Tab 读取）
  useEffect(() => {
    recordVisit(url, title);
  }, [url, title]);

  // 模式派生：key 不匹配 = 加载中（无 effect 同步 setState）
  const mode: DetailMode =
    reader?.key === reloadKey ? "reader" : failedKey === reloadKey ? "fallback" : "loading";

  // 阅读模式：向 /api/reader 要已净化的节点树；失败或正文过短自动回退 iframe
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch(`/api/reader?url=${encodeURIComponent(url)}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(READER_TIMEOUT_MS),
        });
        const data = (await res.json()) as { ok: boolean; nodes?: ReaderNode[] };
        if (cancelled) {
          return;
        }
        if (data.ok && Array.isArray(data.nodes)) {
          setReader({ key: reloadKey, nodes: data.nodes });
          return;
        }
      } catch {
        // 网络失败 / 超时走回退
      }
      if (!cancelled) {
        setFailedKey(reloadKey);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [url, reloadKey]);

  return (
    <div className="flex min-h-dvh flex-col">
      <DetailHeader
        url={url}
        title={title}
        hostname={hostname}
        mode={mode}
        fontRatio={fontRatio}
        onReload={reload}
        onFontRatio={setFontRatio}
        onBack={() => router.back()}
      />
      <LoadProgress mode={mode} reloadKey={reloadKey} />

      {mode === "reader" && reader !== null ? (
        <ReaderArticle key={`r-${reloadKey}`} nodes={reader.nodes} fontRatio={fontRatio} />
      ) : mode === "fallback" ? (
        <WebViewBody key={`w-${reloadKey}`} url={url} title={title} />
      ) : (
        <div className="min-h-[calc(100dvh-58px)] flex-1" />
      )}

      {/* 自绘滚动条 + 阅读进度浮标（阅读模式窗口滚动驱动；回退模式自动隐藏） */}
      <ScrollBarIndicator />
    </div>
  );
}

const FONT_OPTIONS = [90, 100, 120] as const;

function DetailHeader({
  url,
  title,
  hostname,
  mode,
  fontRatio,
  onReload,
  onFontRatio,
  onBack,
}: {
  url: string;
  title: string;
  hostname: string;
  mode: DetailMode;
  fontRatio: number;
  onReload: () => void;
  onFontRatio: (ratio: number) => void;
  onBack: () => void;
}) {
  const t = useTranslations("webDetail");
  const fontLabel = (ratio: number) =>
    ratio === 90 ? t("fontSmall") : ratio === 100 ? t("fontMedium") : t("fontLarge");

  return (
    <header className="sticky top-0 z-40 border-b bg-pal-bar backdrop-blur-2xl">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3">
        <button
          type="button"
          aria-label={t("back")}
          onClick={onBack}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-[0.5px] border-pal-card-border bg-pal-card text-pal-text-primary"
        >
          <IcBack className="h-[18px] w-[18px]" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-base font-medium text-pal-text-primary">{title}</p>
          {hostname !== "" ? (
            <p className="truncate text-[11px] leading-tight text-pal-text-tertiary">{hostname}</p>
          ) : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="more"
              className="h-9 w-9 shrink-0 rounded-full"
            >
              <IcMore className="h-[18px] w-[18px] text-pal-text-primary" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[150px] rounded-2xl">
            <DropdownMenuItem onClick={onReload} className="gap-2">
              <IcRefresh className="h-4 w-4" />
              {t("reload")}
            </DropdownMenuItem>
            {/* 字号三档：仅阅读模式可用（对应原版 小90/中100/大120，当前档打勾） */}
            {mode === "reader" ? (
              <>
                <DropdownMenuSeparator />
                {FONT_OPTIONS.map((ratio) => (
                  <DropdownMenuItem
                    key={ratio}
                    onClick={() => onFontRatio(ratio)}
                    className="justify-between gap-2"
                  >
                    {fontLabel(ratio)}
                    {fontRatio === ratio ? <Check className="h-4 w-4 text-pal-accent" /> : null}
                  </DropdownMenuItem>
                ))}
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="gap-2">
              <a href={url} target="_blank" rel="noreferrer">
                {t("openInNewTab")}
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

const PROGRESS_STEP_MS = 200;

/** 顶部红色加载进度条：loading 渐进模拟，模式落定后冲顶收起 */
function LoadProgress({ mode, reloadKey }: { mode: DetailMode; reloadKey: number }) {
  const [progress, setProgress] = useState(10);

  useEffect(() => {
    if (mode === "loading") {
      const timer = window.setInterval(() => {
        setProgress((current) => (current < 90 ? current + 10 : current));
      }, PROGRESS_STEP_MS);
      return () => window.clearInterval(timer);
    }
    const raf = requestAnimationFrame(() => setProgress(100));
    const timer = window.setTimeout(() => {
      requestAnimationFrame(() => setProgress(0));
    }, 400);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [mode, reloadKey]);

  return (
    <div className="h-0.5 w-full bg-pal-muted">
      <div className="relative mx-auto h-full w-full max-w-5xl overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-pal-accent transition-[width] duration-200"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

/* —— 阅读模式排版（白名单标签 → 类名映射，随主题走） —— */

const READER_CLASS: Record<string, string> = {
  p: "my-4 leading-7",
  h1: "mt-6 mb-3 text-2xl font-bold",
  h2: "mt-6 mb-3 text-xl font-bold",
  h3: "mt-5 mb-2 text-lg font-bold",
  h4: "mt-4 mb-2 text-base font-bold",
  h5: "mt-4 mb-2 text-[15px] font-bold",
  h6: "mt-4 mb-2 text-[15px] font-bold",
  ul: "my-4 list-disc space-y-1 pl-6",
  ol: "my-4 list-decimal space-y-1 pl-6",
  li: "leading-7",
  blockquote: "my-4 border-l-4 border-pal-accent/40 pl-4 text-pal-text-secondary",
  pre: "my-4 overflow-x-auto rounded-lg bg-black/5 p-3 text-[0.85em] leading-6 dark:bg-white/10",
  code: "rounded bg-black/5 px-1 py-0.5 text-[0.85em] dark:bg-white/10",
  table: "my-4 w-full border-collapse text-sm",
  th: "border border-pal-card-border bg-pal-muted px-2 py-1 text-left font-medium",
  td: "border border-pal-card-border px-2 py-1 align-top",
  figure: "my-4",
  figcaption: "mt-1 text-center text-xs text-pal-text-tertiary",
  section: "my-2",
};

/** 只接受 http/https：服务端已绝对化，这里是纵深防御（响应被篡改也不能注入 javascript:） */
function safeUrl(value: string | undefined): string | undefined {
  if (value === undefined || value === "") {
    return undefined;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : undefined;
  } catch {
    return undefined;
  }
}

function renderReaderNodes(nodes: ReaderNode[], keyPrefix: string): ReactNode {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.tag === "#text") {
      return node.text;
    }
    // 纵深防御：客户端不盲信服务端返回的标签 —— 白名单外的标签一律不创建元素
    // （否则被篡改的响应可以借 createElement("script") 执行任意代码）
    if (!ALLOWED_TAGS.has(node.tag)) {
      return null;
    }
    if (node.tag === "br") {
      return <br key={key} />;
    }
    if (node.tag === "hr") {
      return <hr key={key} className="my-4 border-pal-card-border" />;
    }
    if (node.tag === "img") {
      const src = safeUrl(node.attrs?.src);
      if (src === undefined) {
        return null;
      }
      return (
        // eslint-disable-next-line @next/next/no-img-element -- 外站图片地址不可预知，next/image 无法预配置 loader
        <img
          key={key}
          src={src}
          alt={node.attrs?.alt ?? ""}
          loading="lazy"
          className="my-4 max-w-full rounded-lg"
        />
      );
    }
    if (node.tag === "a") {
      return (
        <a
          key={key}
          href={safeUrl(node.attrs?.href)}
          target="_blank"
          rel="noreferrer"
          className="text-pal-accent underline decoration-pal-accent/40 underline-offset-2"
        >
          {renderReaderNodes(node.children ?? [], key)}
        </a>
      );
    }
    return createElement(
      node.tag,
      { key, className: READER_CLASS[node.tag] },
      renderReaderNodes(node.children ?? [], key),
    );
  });
}

/** 阅读模式正文：限宽列 + 字号三档缩放（对应 textZoomRatio 90/100/120） */
function ReaderArticle({ nodes, fontRatio }: { nodes: ReaderNode[]; fontRatio: number }) {
  // 滚动源是页面窗口：隐藏原生滚动条，交给 ScrollBarIndicator 自绘接管
  useEffect(() => {
    document.documentElement.classList.add("hide-native-scrollbar");
    return () => document.documentElement.classList.remove("hide-native-scrollbar");
  }, []);

  return (
    <div className="relative flex flex-1 justify-center">
      <div className="min-h-[calc(100dvh-58px)] w-full max-w-5xl bg-white px-5 py-6 text-pal-text-primary md:border-x md:border-pal-card-border dark:bg-pal-bg-mid">
        <article className="break-words" style={{ fontSize: `${(16 * fontRatio) / 100}px` }}>
          {renderReaderNodes(nodes, "root")}
        </article>
      </div>
    </div>
  );
}

const BLOCKED_GUARD_MS = 8000;

/** 回退模式 iframe 载入体：进度条由父级 LoadProgress 承担；超时兜底 + 错误覆盖层 */
function WebViewBody({ url, title }: { url: string; title: string }) {
  const t = useTranslations("webDetail");
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const loadedRef = useRef(false);
  const cleanupRef = useRef<number[]>([]);

  useEffect(() => {
    const guard = window.setTimeout(() => {
      if (!loadedRef.current) {
        setBlocked(true);
      }
    }, BLOCKED_GUARD_MS);
    cleanupRef.current.push(guard);
    return () => {
      cleanupRef.current.forEach((id) => window.clearTimeout(id));
      cleanupRef.current = [];
    };
  }, []);

  const onIframeLoad = () => {
    loadedRef.current = true;
    setLoaded(true);
  };

  return (
    <div className="relative flex flex-1 justify-center">
      <div className="relative min-h-[calc(100dvh-58px)] w-full max-w-5xl md:border-x md:border-pal-card-border">
        <iframe
          src={url}
          title={title || url}
          onLoad={onIframeLoad}
          className="absolute inset-0 h-full w-full border-0 bg-white"
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          referrerPolicy="no-referrer"
        />
        {blocked && !loaded ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F1F4F9] dark:bg-pal-bg-mid">
            <p className="text-base text-pal-text-primary">{t("blockedTitle")}</p>
            <p className="text-[13px] text-pal-text-tertiary">{t("blockedHint")}</p>
            <div className="mt-2 flex gap-3">
              <Button
                onClick={() => window.location.reload()}
                className="cursor-pointer rounded-full bg-pal-accent px-5 text-white hover:bg-pal-accent/90"
              >
                {t("reload")}
              </Button>
              <Button asChild variant="outline" className="rounded-full px-5">
                <a href={url} target="_blank" rel="noreferrer">
                  {t("openInNewTab")}
                </a>
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
