import { z } from "zod";
import { DEFAULT_READER_ALLOWED_HOSTS } from "@/lib/reader/url-policy";

/*
 * 服务端环境配置：zod 校验 + 默认值兜底（对应鸿蒙 ApiClient 里的硬编码参数）。
 * 仅服务端使用（wanClient / 代理路由 / proxy.ts）；缺失或非法时启动期即报错，而非运行中期。
 * 浏览器侧需要的常量（如请求超时）不走这里，避免把服务端 env 打进客户端包。
 */

const envSchema = z.object({
  // —— wanandroid 上游 ——
  WAN_BASE_URL: z.url().default("https://www.wanandroid.com"),
  /** 单次尝试的读超时（对应鸿蒙 setReadTimeout(15000)） */
  WAN_READ_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  /** 幂等 GET 的最大重试次数（对应 RetryInterceptor(2, 500)） */
  WAN_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  WAN_RETRY_BASE_DELAY_MS: z.coerce.number().int().nonnegative().default(500),
  /** 退避抖动的上限，避免重试风暴对齐（thundering herd） */
  WAN_RETRY_JITTER_MS: z.coerce.number().int().nonnegative().default(250),
  /** 含重试与退避在内的总预算：超时即放弃，绝不超过函数 maxDuration */
  WAN_TOTAL_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  /** 公共内容 GET 进 Next 数据缓存的时长（秒） */
  WAN_PUBLIC_REVALIDATE_SECONDS: z.coerce.number().int().nonnegative().default(120),
  /** 代理转发请求体上限（登录/注册表单远小于此） */
  WAN_MAX_BODY_BYTES: z.coerce.number().int().positive().default(65536),

  // —— 阅读模式 ——
  /** 允许服务端抓取的主机白名单（逗号分隔；覆盖默认值） */
  READER_ALLOWED_HOSTS: z.string().default(DEFAULT_READER_ALLOWED_HOSTS.join(",")),
  READER_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  READER_MAX_HTML_BYTES: z.coerce.number().int().positive().default(3_000_000),
  /** 文章内容静态，按 URL 缓存的时长（秒） */
  READER_CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(3600),

  // —— 防护与可观测 ——
  /** 单实例滑动窗口限流：窗口内每 IP 允许的请求数；0 = 关闭 */
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(0).default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  /** CSP 模式：report-only（默认，灰度）| enforce | off */
  CSP_MODE: z.enum(["report-only", "enforce", "off"]).default("report-only"),
  /** 站点对外基址（sitemap / robots / manifest 用） */
  SITE_URL: z.url().default("http://localhost:3000"),
});

export const env = envSchema.parse({
  WAN_BASE_URL: process.env.WAN_BASE_URL,
  WAN_READ_TIMEOUT_MS: process.env.WAN_READ_TIMEOUT_MS,
  WAN_MAX_RETRIES: process.env.WAN_MAX_RETRIES,
  WAN_RETRY_BASE_DELAY_MS: process.env.WAN_RETRY_BASE_DELAY_MS,
  WAN_RETRY_JITTER_MS: process.env.WAN_RETRY_JITTER_MS,
  WAN_TOTAL_TIMEOUT_MS: process.env.WAN_TOTAL_TIMEOUT_MS,
  WAN_PUBLIC_REVALIDATE_SECONDS: process.env.WAN_PUBLIC_REVALIDATE_SECONDS,
  WAN_MAX_BODY_BYTES: process.env.WAN_MAX_BODY_BYTES,
  READER_ALLOWED_HOSTS: process.env.READER_ALLOWED_HOSTS,
  READER_TIMEOUT_MS: process.env.READER_TIMEOUT_MS,
  READER_MAX_HTML_BYTES: process.env.READER_MAX_HTML_BYTES,
  READER_CACHE_TTL_SECONDS: process.env.READER_CACHE_TTL_SECONDS,
  RATE_LIMIT_MAX_REQUESTS: process.env.RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS,
  CSP_MODE: process.env.CSP_MODE,
  SITE_URL: process.env.SITE_URL,
});
