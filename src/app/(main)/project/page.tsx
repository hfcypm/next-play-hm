import { ProjectView } from "@/views/project-view";

// 数据经 /api/wan 代理客户端取数（服务端 120s 数据缓存），页面壳保持轻量
export const dynamic = "force-dynamic";

/** 项目页（对应鸿蒙 Project）：分类胶囊 + 项目列表，客户端取数。 */
export default function ProjectPage() {
  return <ProjectView />;
}
