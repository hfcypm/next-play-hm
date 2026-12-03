import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { OfficialView } from "@/views/official-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("official");
  return { title: t("title") };
}

/** 公众号页：分类胶囊 + 文章列表，客户端取数（服务端 120s 数据缓存）。 */
export default function OfficialPage() {
  return (
    <RouteIntlProvider namespaces={["official"]}>
      <OfficialView />
    </RouteIntlProvider>
  );
}
