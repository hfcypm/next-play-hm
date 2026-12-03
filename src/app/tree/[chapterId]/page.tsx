import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import { getTreeArticles, getTrees } from "@/lib/wan/server/tree";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { TreeDetailView } from "@/views/tree-detail-view";

/*
 * 体系二级详情（对应鸿蒙 TreeDetail，路由名 TreeDetail）：
 * RSC 从 /tree/json 解析指定章节（整章对象语义对应 TreeDetailParam），并预取
 * 第一个二级目录的文章首屏；章节不存在时 404。
 *
 * - 体系树与首屏文章都走 unstable_cache（见 lib/wan/server/tree.ts）：
 *   同一请求内 generateMetadata 与页面共享一次读取（React cache），
 *   跨请求共享 5 分钟 / 2 分钟的公共缓存
 * - 上游失败 → 抛出，由错误边界展示可重试的错误态；只有「树在手、章节不存在」才 404
 */

type Params = Promise<{ chapterId: string }>;

const loadTrees = cache(() => getTrees());

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { chapterId } = await params;
  const t = await getTranslations("system");
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 0) {
    return { title: t("title") };
  }
  const trees = await loadTrees().catch(() => null);
  const chapter = trees?.find((item) => item.id === id);
  return { title: chapter?.name ?? t("title") };
}

export default async function TreeDetailPage({ params }: { params: Params }) {
  const { chapterId } = await params;
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 0) {
    notFound();
  }

  const trees = await loadTrees();
  const chapter = trees.find((item) => item.id === id) ?? null;
  if (!chapter) {
    notFound();
  }

  const firstSection = chapter.sections[0] ?? null;
  // 文章首屏预取失败不阻塞渲染：交由客户端 query 重拉
  const firstPage = firstSection
    ? await getTreeArticles(firstSection.id, 0).catch(() => null)
    : null;

  return (
    <RouteIntlProvider namespaces={["system"]}>
      <TreeDetailView
        chapter={chapter}
        initialArticles={
          firstPage ? { items: firstPage.articles, over: firstPage.over } : undefined
        }
      />
    </RouteIntlProvider>
  );
}
