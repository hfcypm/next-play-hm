import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HomeView } from "@/views/home-view";

// 数据经 /api/wan 代理客户端取数（服务端 120s 数据缓存），页面壳保持轻量：
// 切页秒开，跨境回源由代理缓存层兜住——不再在 RSC 里实时拉 wanandroid。
// 整站因根布局读 cookie（语言）+ nonce CSP 而动态渲染，无需再标 force-dynamic。

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tabs");
  return { title: t("home") };
}

/** 博文页（对应鸿蒙 HomePage）：Banner + 文章流，客户端取数。 */
export default function HomePage() {
  return <HomeView />;
}
