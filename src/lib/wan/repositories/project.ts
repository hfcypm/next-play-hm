import { wanRequest } from "../client";
import type { ProjectItem, ProjectPage, ProjectTab } from "../models";
import {
  projectPageDtoSchema,
  projectTabListSchema,
  type ProjectDto,
} from "../types";

/*
 * 项目仓库：复刻鸿蒙 ProjectRepository。
 * page_size 恒传 30（接口允许 1-40，一旦传入后续分页必须恒带同值）。
 */

export const PROJECT_PAGE_SIZE = 30;

/** DTO → UI 模型转换唯一发生地（逻辑同鸿蒙 ProjectRepository） */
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

/** 项目分类标签：一次全量 */
export async function getProjectTabs(cookie?: string): Promise<ProjectTab[]> {
  const { result } = await wanRequest(projectTabListSchema, "/project/tree/json", {
    cookie,
  });
  return result.data.map((dto) => ({ id: dto.id, name: dto.name }));
}

/** 指定分类的项目分页：page 从 1 起（对应鸿蒙 ProjectViewModel 游标从 1 起） */
export async function getProjects(
  cid: number,
  page: number,
  cookie?: string
): Promise<ProjectPage> {
  const { result } = await wanRequest(
    projectPageDtoSchema,
    `/project/list/${page}/json`,
    { cookie, query: { cid, page_size: PROJECT_PAGE_SIZE } }
  );
  return {
    items: result.data.datas.map(toProjectItem),
    over: result.data.over,
  };
}
