import { getWxArticles, getWxChapters } from "@/lib/wan/repositories/wxarticle";
import { OfficialView } from "@/views/official-view";

export const dynamic = "force-dynamic";

/**
 * 公众号页（原版为占位，按决策用真实接口补全）：
 * RSC 首屏拉取公众号分类 + 第一个公众号的文章第一页。
 */
export default async function OfficialPage() {
  const chapters = await getWxChapters().catch(() => null);
  const firstChapter = chapters?.[0] ?? null;
  const firstPage = firstChapter
    ? await getWxArticles(firstChapter.id, 1).catch(() => null)
    : null;

  return (
    <OfficialView
      initialChapters={chapters ?? undefined}
      initialArticles={
        firstPage ? { items: firstPage.articles, over: firstPage.over } : undefined
      }
    />
  );
}
