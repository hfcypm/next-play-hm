import { notFound } from "next/navigation";
import { getTreeArticles, getTrees } from "@/lib/wan/repositories/tree";
import { TreeDetailView } from "@/views/tree-detail-view";

export const dynamic = "force-dynamic";

/**
 * 体系二级详情（对应鸿蒙 TreeDetail，路由名 TreeDetail）：
 * RSC 从 /tree/json 解析指定章节（整章对象语义对应 TreeDetailParam），并预取
 * 第一个二级目录的文章首屏；章节不存在时 404。
 */
export default async function TreeDetailPage({
  params,
}: {
  params: Promise<{ chapterId: string }>;
}) {
  const { chapterId } = await params;
  const id = Number(chapterId);
  if (!Number.isFinite(id)) {
    notFound();
  }

  const trees = await getTrees().catch(() => null);
  const chapter = trees?.find((item) => item.id === id) ?? null;
  if (!chapter) {
    notFound();
  }

  const firstSection = chapter.sections[0] ?? null;
  const firstPage = firstSection
    ? await getTreeArticles(firstSection.id, 0).catch(() => null)
    : null;

  return (
    <TreeDetailView
      chapter={chapter}
      initialArticles={
        firstPage ? { items: firstPage.articles, over: firstPage.over } : undefined
      }
    />
  );
}
