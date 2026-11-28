import { getArticles } from "@/lib/wan/repositories/article";
import { getBanners } from "@/lib/wan/repositories/banner";
import { HomeView } from "@/views/home-view";

// 实时内容流：每次请求动态渲染，不在构建期固化数据
export const dynamic = "force-dynamic";

/**
 * 博文页（对应鸿蒙 HomePage）：
 * RSC 首屏并发拉取 banner + 文章第一页注入客户端（banner 失败降级空数组、
 * 文章失败交给客户端加载态 —— 与 HomeViewModel 语义一致）。
 */
export default async function HomePage() {
  const [banners, firstPage] = await Promise.all([
    getBanners().catch(() => []),
    getArticles(0).catch(() => null),
  ]);

  return (
    <HomeView
      initialBanners={banners}
      initialArticles={
        firstPage ? { items: firstPage.articles, over: firstPage.over } : undefined
      }
    />
  );
}
