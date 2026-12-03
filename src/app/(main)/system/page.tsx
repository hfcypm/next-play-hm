import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { SystemView } from "@/views/system-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("system");
  return { title: t("title") };
}

/** 体系页（对应鸿蒙 System）：分类宫格，客户端取数（服务端 120s 数据缓存）。 */
export default function SystemPage() {
  return (
    <RouteIntlProvider namespaces={["system"]}>
      <SystemView />
    </RouteIntlProvider>
  );
}
