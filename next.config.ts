import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // cookie 会话驱动的动态渲染应用（wanandroid 鉴权代理），不启用 cacheComponents 静态壳模型
  images: {
    // 所有 <Image> 目前都是 unoptimized（外站图片地址不可预知）。这里只放行
    // 玩 Android 自有图床，避免图片优化器被当作开放代理（上一版是 hostname: "**"）。
    remotePatterns: [{ protocol: "https", hostname: "www.wanandroid.com" }],
  },
  // 基础安全响应头。CSP 由 src/proxy.ts 按请求下发（nonce + CSP_MODE 灰度），不在这里配
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
