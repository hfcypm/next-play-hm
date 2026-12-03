import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseExternalUrl } from "@/lib/reader/url-policy";
import { RouteIntlProvider } from "@/components/i18n/route-intl-provider";
import { WebDetailView } from "@/views/web-detail-view";

type SearchParams = Promise<{ url?: string | string[]; title?: string | string[] }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const params = await searchParams;
  const target = parseExternalUrl(first(params.url) ?? "");
  return { title: first(params.title)?.trim() || target?.hostname || "文章" };
}

/**
 * 文章详情（对应鸿蒙 WebDetail，路由名 WebDetail）：
 * searchParams 携带 url + title（对应 WebDetailParam{url, title}）。
 * url 必须过外链策略（http/https、非私网/回环主机）：不合法直接 404，
 * 避免本站被当作「可信外壳」装任意页面（钓鱼）/ 触发服务端抓取内网（SSRF）。
 */
export default async function WebDetailPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const target = parseExternalUrl(first(params.url) ?? "");
  if (target === null) {
    notFound();
  }
  return (
    <RouteIntlProvider namespaces={["webDetail"]}>
      <WebDetailView url={target.toString()} title={first(params.title) ?? ""} />
    </RouteIntlProvider>
  );
}
