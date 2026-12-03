import type { MetadataRoute } from "next";
import { env } from "@/lib/config/env";

export default function robots(): MetadataRoute.Robots {
  const base = env.SITE_URL.replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // 代理 / 观测端点无索引价值；登录注册与个人页为纯应用页
        disallow: ["/api/", "/login", "/register", "/mine"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
