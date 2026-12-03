import type { Banner } from "../models";
import type { BannerDto } from "../types";

/** 轮播图域：DTO → UI 模型映射（对应鸿蒙 BannerRepository）。 */
export function toBanners(dtos: readonly BannerDto[]): Banner[] {
  return dtos.map((dto) => ({
    id: dto.id,
    title: dto.title,
    imageUrl: dto.imagePath,
    link: dto.url,
  }));
}
