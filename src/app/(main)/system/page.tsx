import { SystemView } from "@/views/system-view";

export const dynamic = "force-dynamic";

/** 体系页（对应鸿蒙 System）：分类宫格，客户端取数（服务端 120s 数据缓存）。 */
export default function SystemPage() {
  return <SystemView />;
}
