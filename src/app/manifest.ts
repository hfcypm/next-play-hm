import type { MetadataRoute } from "next";

/** PWA 清单：移动端「添加到主屏幕」后以 standalone 打开，贴近原生客户端形态 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PlayHM",
    short_name: "PlayHM",
    description: "仿「玩 Android」客户端 · 鸿蒙工程 PlayHM 的 Next.js 1:1 复刻",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f6fa",
    theme_color: "#e8423f",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
