import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { MineView } from "@/views/mine-view";
import { isLanguageMode, LOCALE_COOKIE } from "@/i18n/config";
import { WAN_AUTH_COOKIE } from "@/lib/api/session";
import {
  fetchCoinPage,
  fetchCoinRank,
  fetchCollectPage,
  fetchMyShares,
} from "@/lib/wan/server/mine";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("mine");
  return { title: t("title") };
}

/**
 * 本次请求的渲染时刻（毫秒），作为积分趋势的分日锚点。
 *
 * 放在组件外的独立函数里：服务端组件每次调用对应一次请求（不是可重入的纯渲染），
 * 「现在」本来就该取真实时间；直接写在组件体里会被 react-hooks/purity 判为不纯。
 */
function renderTime(): number {
  return Date.now();
}

/**
 * 我的页（对应鸿蒙 Mine）。
 *
 * SSR 只做首屏优化：读到 wan_auth 会话 cookie 时并行发起三个用户态预取（积分 / 收藏 / 分享）
 * 与一个公开预取（积分排行榜），**只发起、不 await** —— Promise 直接交给客户端组件，
 * 在各自的 Suspense 边界内流式补上，外壳（用户卡 / 设置 / 皮肤）不被跨境回源拖住。
 * 用户态数据恒 no-store、绝不进共享缓存（否则会串号）；预取失败 / 超时 / 会话过期一律 resolve 为 null，
 * 客户端 hooks 照常经 /api/wan 取数 —— 客户端始终是唯一真相。
 * 排行榜与登录态无关，可进共享缓存（5 分钟），所以它的预取不带 cookie。
 */
export default async function MinePage() {
  const store = await cookies();
  const mode = store.get(LOCALE_COOKIE)?.value ?? "system";
  const authCookie = store.get(WAN_AUTH_COOKIE)?.value ?? "";
  const hasSession = authCookie !== "";
  return (
    <RouteIntlProvider namespaces={["mine", "theme", "language", "skins"]}>
      <MineView
        languageMode={isLanguageMode(mode) ? mode : "system"}
        hasSession={hasSession}
        coins={hasSession ? fetchCoinPage(authCookie) : null}
        rank={hasSession ? fetchCoinRank() : null}
        collect={hasSession ? fetchCollectPage(authCookie) : null}
        shares={hasSession ? fetchMyShares(authCookie) : null}
        anchorMs={renderTime()}
      />
    </RouteIntlProvider>
  );
}
