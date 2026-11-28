import { wanRequest } from "../client";
import type { Banner } from "../models";
import { bannerListSchema } from "../types";

/** 轮播图仓库：复刻鸿蒙 BannerRepository。无参数、一次全量。 */
export async function getBanners(cookie?: string): Promise<Banner[]> {
  const { result } = await wanRequest(bannerListSchema, "/banner/json", { cookie });
  return result.data.map((dto) => ({
    id: dto.id,
    title: dto.title,
    imageUrl: dto.imagePath,
    link: dto.url,
  }));
}
