import { WebDetailView } from "@/views/web-detail-view";

export const dynamic = "force-dynamic";

/**
 * 文章详情（对应鸿蒙 WebDetail，路由名 WebDetail）：
 * searchParams 携带 url + title（对应 WebDetailParam{url, title}）。
 */
export default async function WebDetailPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string; title?: string }>;
}) {
  const { url, title } = await searchParams;
  if (!url) {
    throw new Error("missing url param");
  }
  return <WebDetailView url={url} title={title ?? ""} />;
}
