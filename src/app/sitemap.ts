import type { MetadataRoute } from "next";
import { env } from "@/lib/config/env";

/** 内容型页面进 sitemap；登录 / 注册 / 我的 / API 不进 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.SITE_URL.replace(/\/$/, "");
  const lastModified = new Date();
  type Frequency = "hourly" | "daily" | "weekly" | "monthly";
  const routes: { path: string; changeFrequency: Frequency; priority: number }[] = [
    { path: "", changeFrequency: "hourly", priority: 1 },
    { path: "/project", changeFrequency: "daily", priority: 0.8 },
    { path: "/official", changeFrequency: "daily", priority: 0.8 },
    { path: "/system", changeFrequency: "weekly", priority: 0.7 },
    { path: "/lab", changeFrequency: "monthly", priority: 0.3 },
  ];
  return routes.map((route) => ({
    url: `${base}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
