import type { WxChapter } from "../models";
import type { WxChapterDto } from "../types";

/*
 * 公众号域：原版鸿蒙此页为占位（未实现），按已确认决策用真实接口补全。
 * 端点与分页大小在 endpoints.ts；取数经 /api/wan 代理在浏览器侧完成。
 */

export function toWxChapters(dtos: readonly WxChapterDto[]): WxChapter[] {
  return dtos.map((dto) => ({ id: dto.id, name: dto.name }));
}
