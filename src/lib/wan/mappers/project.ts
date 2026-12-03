import type { ProjectItem, ProjectTab } from "../models";
import type { ProjectDto, ProjectTabDto } from "../types";

/*
 * 项目域：DTO → UI 模型映射（对应鸿蒙 ProjectRepository）。
 * 端点与分页大小在 endpoints.ts；取数经 /api/wan 代理在浏览器侧完成。
 */

export function toProjectItem(dto: ProjectDto): ProjectItem {
  let author = dto.author;
  if (author === "") {
    author = dto.shareUser;
  }
  if (author === "") {
    author = "匿名作者";
  }
  return {
    id: dto.id,
    title: dto.title,
    desc: dto.desc,
    cover: dto.envelopePic,
    author,
    time: dto.niceDate,
    link: dto.link,
  };
}

export function toProjectTabs(dtos: readonly ProjectTabDto[]): ProjectTab[] {
  return dtos.map((dto) => ({ id: dto.id, name: dto.name }));
}
