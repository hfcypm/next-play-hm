import type { TreeChapter, TreeSection } from "../models";
import type { TreeDto } from "../types";

/** 体系域：DTO → UI 模型映射（与 RSC 预取、客户端 useTrees 共用）。 */
export function toTreeChapters(dtos: readonly TreeDto[]): TreeChapter[] {
  return dtos.map((dto) => ({
    id: dto.id,
    name: dto.name,
    sections: dto.children.map((child): TreeSection => ({ id: child.id, name: child.name })),
  }));
}
