import { getProjectTabs, getProjects } from "@/lib/wan/repositories/project";
import { ProjectView } from "@/views/project-view";

export const dynamic = "force-dynamic";

/**
 * 项目页（对应鸿蒙 Project）：
 * RSC 首屏拉取分类标签 + 第一个分类的项目第一页
 * （对应 loadTabs 自动选中第一个分类；tabs 失败交客户端重拉）。
 */
export default async function ProjectPage() {
  const tabs = await getProjectTabs().catch(() => null);
  const firstTab = tabs?.[0] ?? null;
  const firstPage = firstTab
    ? await getProjects(firstTab.id, 1).catch(() => null)
    : null;

  return (
    <ProjectView
      initialTabs={tabs ?? undefined}
      initialItems={firstPage ?? undefined}
    />
  );
}
