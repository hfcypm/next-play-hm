import { z } from "zod";

/*
 * 服务端环境配置：zod 校验 + 默认值兜底（对应鸿蒙 ApiClient 里的硬编码参数）。
 * 仅服务端使用（wanClient / 代理路由）；缺失或非法时启动期即报错，而非运行中期。
 */

const envSchema = z.object({
  WAN_BASE_URL: z.url().default("https://www.wanandroid.com"),
  WAN_READ_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  WAN_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  WAN_RETRY_BASE_DELAY_MS: z.coerce.number().int().nonnegative().default(500),
});

export const env = envSchema.parse({
  WAN_BASE_URL: process.env.WAN_BASE_URL,
  WAN_READ_TIMEOUT_MS: process.env.WAN_READ_TIMEOUT_MS,
  WAN_MAX_RETRIES: process.env.WAN_MAX_RETRIES,
  WAN_RETRY_BASE_DELAY_MS: process.env.WAN_RETRY_BASE_DELAY_MS,
});
