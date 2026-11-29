import { OfficialView } from "@/views/official-view";

export const dynamic = "force-dynamic";

/** 公众号页：分类胶囊 + 文章列表，客户端取数（服务端 120s 数据缓存）。 */
export default function OfficialPage() {
  return <OfficialView />;
}
