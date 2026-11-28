import { getTrees } from "@/lib/wan/repositories/tree";
import { SystemView } from "@/views/system-view";

export const dynamic = "force-dynamic";

/** 体系页（对应鸿蒙 System）：/tree/json 一次全量注入客户端。 */
export default async function SystemPage() {
  const chapters = await getTrees().catch(() => null);
  return <SystemView initialChapters={chapters ?? undefined} />;
}
