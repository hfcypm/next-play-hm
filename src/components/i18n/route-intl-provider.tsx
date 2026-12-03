import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { pickMessages, SHARED_NAMESPACES, type MessageNamespace } from "@/i18n/namespaces";

/*
 * 路由级文案下发（服务端组件）：
 * 只把「外壳 + 本路由」的 namespace 传给客户端 Provider，
 * 其余文案不进 RSC 载荷、不参与水合。
 *
 * 注意：next-intl 的嵌套 Provider 是「替换」而非「合并」，
 * 所以这里必须带上 SHARED_NAMESPACES，否则外壳组件（导航 / 列表脚 / 错误态）会丢文案。
 */
export async function RouteIntlProvider({
  namespaces,
  children,
}: {
  namespaces: readonly MessageNamespace[];
  children: ReactNode;
}) {
  const messages = await getMessages();
  return (
    <NextIntlClientProvider
      messages={pickMessages(messages, [...SHARED_NAMESPACES, ...namespaces])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
