import { cookies } from "next/headers";
import { MineView } from "@/views/mine-view";
import { isLanguageMode, LOCALE_COOKIE } from "@/i18n/config";

export const dynamic = "force-dynamic";

/** 我的页（对应鸿蒙 Mine）：登录态经 cookie 会话由客户端查询获得。 */
export default async function MinePage() {
  const store = await cookies();
  const mode = store.get(LOCALE_COOKIE)?.value ?? "system";
  return <MineView languageMode={isLanguageMode(mode) ? mode : "system"} />;
}
