import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { WebVitals } from "@/components/observability/web-vitals";
import { pickMessages, SHARED_NAMESPACES } from "@/i18n/namespaces";
import { Providers } from "@/components/providers";
import { resolveSkin, SKIN_COOKIE } from "@/lib/config/skins";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";
// 皮肤样式必须在 globals.css 之后：同特异性的 [data-skin] 覆盖 :root / .dark
import "./skins.css";
// 液态玻璃（底栏等悬浮层）：只读调色板 token，放在最后方便后续按需覆盖
import "./liquid-glass.css";

export const metadata: Metadata = {
  title: {
    default: "PlayHM",
    template: "%s · PlayHM",
  },
  description: "仿「玩 Android」客户端 · 鸿蒙工程 PlayHM 的 Next.js 1:1 复刻",
};

export const viewport: Viewport = {
  // 移动端视口与主题色（对应鸿蒙 statusBarBg 的 Web 等价物）
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/*
 * 全站动态渲染（未启用 cacheComponents 静态壳模型）的两个原因：
 * 1. 语言来自 cookie（app_language）+ Accept-Language，根布局必须读请求态
 * 2. nonce CSP（见 src/proxy.ts）要求页面在请求时渲染才能注入 nonce
 * （皮肤同样来自 cookie 'app_skin'，但即使没有它也已经是动态渲染）
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, messages, nonce, skin] = await Promise.all([
    getLocale(),
    getMessages(),
    // proxy.ts 写入请求头的 nonce：传给 next-themes 的内联脚本（见 components/providers.tsx）
    headers().then((h) => h.get("x-nonce") ?? undefined),
    cookies().then((store) => resolveSkin(store.get(SKIN_COOKIE)?.value)),
  ]);

  return (
    <html
      lang={locale}
      data-skin={skin}
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* 只下发外壳 / 通用 namespace；各路由用 RouteIntlProvider 追加自己的（见 i18n/namespaces.ts） */}
        <NextIntlClientProvider messages={pickMessages(messages, SHARED_NAMESPACES)}>
          <Providers nonce={nonce} skin={skin}>
            {children}
          </Providers>
          <WebVitals />
          <Toaster position="top-center" />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
