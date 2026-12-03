import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { MineView } from "@/views/mine-view";
import { isLanguageMode, LOCALE_COOKIE } from "@/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("mine");
  return { title: t("title") };
}

/** 我的页（对应鸿蒙 Mine）：登录态经 cookie 会话由客户端查询获得。 */
export default async function MinePage() {
  const store = await cookies();
  const mode = store.get(LOCALE_COOKIE)?.value ?? "system";
  return (
    <RouteIntlProvider namespaces={["mine", "theme", "language", "skins"]}>
      <MineView languageMode={isLanguageMode(mode) ? mode : "system"} />
    </RouteIntlProvider>
  );
}
