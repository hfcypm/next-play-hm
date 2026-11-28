"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { IcBack, IcMore, IcRefresh } from "@/components/icons/hm-icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

/*
 * 文章详情视图（对应鸿蒙 WebDetail + PowerWebView）：
 * - 顶栏 56 高：返回圆钮 + 居中标题 + 三圆点菜单（磨砂弹层）
 * - WebView → iframe（站点经 X-Frame-Options 拒绝内嵌时展示原版风格错误覆盖层）
 * - 顶部红色加载进度条（复刻 Progress 线性 2 高 #E8423F）
 * - 菜单：刷新 + 新标签页打开（字号缩放跨域不可行，原版三档字号由新标签承载）
 * - 返回语义：iframe 内历史无法跨域探测，Web 统一返回上一路由页
 *
 * 刷新通过 key 重挂载 WebViewBody 实现：进度/加载/超时态随 key 全量复位，
 * 避免在 effect 中同步 setState（react-hooks/set-state-in-effect）。
 */

export function WebDetailView({ url, title }: { url: string; title: string }) {
  const t = useTranslations("webDetail");
  const router = useRouter();
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  return (
    <div className="flex min-h-dvh flex-col">
      {/* 顶栏 56 高：毛玻璃底 + 发丝线；PC 上内容与正文区对齐（max-w 容器） */}
      <header className="sticky top-0 z-40 border-b bg-pal-bar backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3">
          <button
            type="button"
            aria-label={t("back")}
            onClick={() => router.back()}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-[0.5px] border-pal-card-border bg-pal-card text-pal-text-primary"
          >
            <IcBack className="h-[18px] w-[18px]" />
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-base font-medium text-pal-text-primary">
            {title}
          </p>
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
              <DropdownMenuItem onClick={reload} className="gap-2">
                <IcRefresh className="h-4 w-4" />
                {t("reload")}
              </DropdownMenuItem>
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

      <WebViewBody key={reloadKey} url={url} title={title} />
    </div>
  );
}

const PROGRESS_STEP_MS = 200;
const BLOCKED_GUARD_MS = 8000;

/** iframe 载入体：进度模拟（异步定时器内 setState）+ 超时兜底 + 错误覆盖层 */
function WebViewBody({ url, title }: { url: string; title: string }) {
  const t = useTranslations("webDetail");
  const [progress, setProgress] = useState(10);
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const loadedRef = useRef(false);
  const cleanupRef = useRef<number[]>([]);

  // 进度模拟：interval 回调内 setState（异步，非 effect 同步路径）
  useEffect(() => {
    const timer = window.setInterval(() => {
      setProgress((current) => (current < 90 ? current + 10 : current));
    }, PROGRESS_STEP_MS);
    cleanupRef.current.push(timer);
    // 超时兜底：8s 未触发 onLoad 视为站点拒绝内嵌
    const guard = window.setTimeout(() => {
      if (!loadedRef.current) {
        setBlocked(true);
      }
    }, BLOCKED_GUARD_MS);
    cleanupRef.current.push(guard);
    return () => {
      cleanupRef.current.forEach((id) => window.clearInterval(id));
      cleanupRef.current = [];
    };
  }, []);

  const onIframeLoad = () => {
    loadedRef.current = true;
    setLoaded(true);
    setProgress(100);
    const timer = window.setTimeout(() => setProgress(0), 400);
    cleanupRef.current.push(timer);
  };

  return (
    <>
      {/* 顶部加载进度条：红色 2 高；md+ 与限宽正文列对齐 */}
      <div className="h-0.5 w-full bg-pal-muted">
        <div className="relative mx-auto h-full w-full max-w-5xl overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-pal-accent transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* 正文区：移动端全宽（1:1）；md+ 限宽居中，两侧留白与顶栏对齐 */}
      <div className="relative flex flex-1 justify-center">
        <div className="relative min-h-[calc(100dvh-58px)] w-full max-w-5xl md:border-x md:border-pal-card-border">
          <iframe
            src={url}
            title={title || url}
            onLoad={onIframeLoad}
            className="absolute inset-0 h-full w-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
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
    </>
  );
}
