"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { resolveSkin, SKIN_COOKIE, SKIN_COOKIE_MAX_AGE, type AppSkin } from "@/lib/config/skins";

/*
 * 皮肤状态（跨路由共享，根布局挂载一次）。
 *
 * 唯一真相是 'app_skin' cookie：
 * - 服务端（根布局）读 cookie 渲染 <html data-skin> → 首屏就是正确皮肤，无闪烁
 * - 客户端用 useSyncExternalStore 订阅同一个 cookie：水合后若服务端 HTML 与 cookie 不一致
 *   （被缓存的 HTML、Router Cache 里的旧值）会自动校正
 * - setSkin 直接写 cookie：同步生效、无网络往返；连续快速点选时最后一次点击必然胜出
 *   （若走 Server Action，并发请求可能乱序落库，出现「界面是 B、刷新后是 A」）
 */

interface SkinContextValue {
  skin: AppSkin;
  setSkin: (next: AppSkin) => void;
}

const SkinContext = createContext<SkinContextValue | null>(null);

type Listener = () => void;

const listeners = new Set<Listener>();

const COOKIE_PATTERN = new RegExp(`(?:^|;\\s*)${SKIN_COOKIE}=([^;]*)`);

function readSkinCookie(): AppSkin {
  return resolveSkin(COOKIE_PATTERN.exec(document.cookie)?.[1]);
}

/** cookie 只会被本模块改写，因此订阅只需覆盖「自己写入」这一种变化 */
function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 客户端快照：始终是 cookie 的当前值（只在浏览器调用，SSR 走 getServerSnapshot） */
function getSnapshot(): AppSkin {
  return readSkinCookie();
}

function writeSkinCookie(skin: AppSkin): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SKIN_COOKIE}=${skin}; Path=/; Max-Age=${SKIN_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  for (const listener of listeners) {
    listener();
  }
}

export function SkinProvider({
  initialSkin,
  children,
}: {
  initialSkin: AppSkin;
  children: ReactNode;
}) {
  // getServerSnapshot 只在 SSR 与水合时使用：必须是服务端渲染时的那个值（根布局读到的 cookie）
  const skin = useSyncExternalStore(subscribe, getSnapshot, () => initialSkin);

  // <html data-skin> 是所有皮肤 CSS 的开关：首屏由服务端渲染，之后由客户端状态接管
  useEffect(() => {
    document.documentElement.dataset.skin = skin;
  }, [skin]);

  const setSkin = useCallback((next: AppSkin) => {
    writeSkinCookie(next);
  }, []);

  const value = useMemo<SkinContextValue>(() => ({ skin, setSkin }), [skin, setSkin]);

  return <SkinContext value={value}>{children}</SkinContext>;
}

export function useSkin(): SkinContextValue {
  const context = useContext(SkinContext);
  if (context === null) {
    throw new Error("useSkin 必须在 <SkinProvider> 内使用");
  }
  return context;
}
