"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { toast } from "sonner";
import { apiWan, apiWanData, apiWanForm, apiWanGet } from "@/lib/wan/api-client";
import { WanError } from "@/lib/wan/error";
import { friendlyWanError } from "@/lib/wan/error-message";
import { ARTICLE_PAGE_SIZE, toArticle } from "@/lib/wan/repositories/article";
import { toProjectItem } from "@/lib/wan/repositories/project";
import type {
  Article,
  Banner,
  ProjectItem,
  ProjectTab,
  TreeChapter,
  User,
  WxChapter,
} from "@/lib/wan/models";
import {
  articlePageDtoSchema,
  bannerListSchema,
  projectPageDtoSchema,
  projectTabListSchema,
  treeDtoSchema,
  userInfoPageDtoSchema,
  userDtoSchema,
  wxChapterListSchema,
} from "@/lib/wan/types";

/*
 * 客户端数据 hooks：复刻鸿蒙 4 个 ViewModel 的状态语义。
 * - useInfiniteQuery 承担分页游标/竞态隔离/双守卫（hasNextPage && !isFetchingNextPage），
 *   cid 进 queryKey：切分类天然竞态隔离（对应 ProjectViewModel 的迟到响应丢弃）
 * - banner 失败静默降级为空数组（对应 HomeViewModel 的降级策略）
 * - 文章失败保留旧列表（TanStack Query 错误时不清空 data），仅空列表时展示错误态
 */

/** useInfiniteQuery 的单页数据形状（items + over 封口标记） */
export interface PageData<T> {
  items: T[];
  over: boolean;
}

async function fetchArticlePage(page: number): Promise<PageData<Article>> {
  const dto = await apiWanData(
    articlePageDtoSchema,
    `/article/list/${page}/json?page_size=${ARTICLE_PAGE_SIZE}`,
  );
  return { items: dto.datas.map(toArticle), over: dto.over };
}

async function fetchProjectPage(cid: number, page: number): Promise<PageData<ProjectItem>> {
  const dto = await apiWanData(
    projectPageDtoSchema,
    `/project/list/${page}/json?cid=${cid}&page_size=30`,
  );
  return { items: dto.datas.map(toProjectItem), over: dto.over };
}

async function fetchWxArticlePage(id: number, page: number): Promise<PageData<Article>> {
  const dto = await apiWanData(
    articlePageDtoSchema,
    `/wxarticle/list/${id}/${page}/json?page_size=30`,
  );
  return { items: dto.datas.map(toArticle), over: dto.over };
}

// 空 datas 视为到底（对应鸿蒙「空页封口」防触底死循环）
function pageHasNext(last: PageData<unknown> | undefined): boolean {
  return last !== undefined && !last.over && last.items.length > 0;
}

/** 首页文章流（page 从 0 起；可注入 RSC 首屏数据） */
export function useHomeArticles(initial?: PageData<Article>) {
  return useInfiniteQuery({
    queryKey: ["wan", "articles"],
    queryFn: ({ pageParam }) => fetchArticlePage(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    initialData: initial !== undefined ? { pages: [initial], pageParams: [0] } : undefined,
  });
}

/** 轮播图：失败静默降级为空数组（对应 HomeViewModel banner 降级） */
export function useBanners(initial?: Banner[]) {
  return useQuery({
    queryKey: ["wan", "banners"],
    queryFn: async () => {
      try {
        const dto = await apiWanData(bannerListSchema, "/banner/json");
        const banners: Banner[] = dto.map((b) => ({
          id: b.id,
          title: b.title,
          imageUrl: b.imagePath,
          link: b.url,
        }));
        return banners;
      } catch {
        // banner 失败降级，不影响文章流
        return [] as Banner[];
      }
    },
    initialData: initial,
  });
}

/** 项目分类标签（一次全量） */
export function useProjectTabs(initial?: ProjectTab[]) {
  return useQuery({
    queryKey: ["wan", "project", "tabs"],
    queryFn: async () => {
      const dto = await apiWanData(projectTabListSchema, "/project/tree/json");
      const tabs: ProjectTab[] = dto.map((t) => ({ id: t.id, name: t.name }));
      return tabs;
    },
    initialData: initial,
  });
}

/** 指定分类的项目列表（page 从 1 起） */
export function useProjectArticles(cid: number | null, initial?: PageData<ProjectItem>) {
  return useInfiniteQuery({
    queryKey: ["wan", "project", "list", cid],
    queryFn: ({ pageParam }) => fetchProjectPage(cid as number, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    enabled: cid !== null,
    initialData:
      initial !== undefined && cid !== null ? { pages: [initial], pageParams: [1] } : undefined,
  });
}

/** 公众号分类（一次全量） */
export function useWxChapters(initial?: WxChapter[]) {
  return useQuery({
    queryKey: ["wan", "wx", "chapters"],
    queryFn: async () => {
      const dto = await apiWanData(wxChapterListSchema, "/wxarticle/chapters/json");
      const chapters: WxChapter[] = dto.map((c) => ({ id: c.id, name: c.name }));
      return chapters;
    },
    initialData: initial,
  });
}

/** 公众号文章列表（page 从 1 起） */
export function useWxArticles(id: number | null, initial?: PageData<Article>) {
  return useInfiniteQuery({
    queryKey: ["wan", "wx", "list", id],
    queryFn: ({ pageParam }) => fetchWxArticlePage(id as number, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    enabled: id !== null,
    initialData:
      initial !== undefined && id !== null ? { pages: [initial], pageParams: [1] } : undefined,
  });
}

/** 体系树（一次全量，对应 TreeViewModel） */
export function useTrees(initial?: TreeChapter[]) {
  return useQuery({
    queryKey: ["wan", "tree"],
    queryFn: async () => {
      const dto = await apiWanData(z.array(treeDtoSchema), "/tree/json");
      const chapters: TreeChapter[] = dto.map((chapter) => ({
        id: chapter.id,
        name: chapter.name,
        sections: chapter.children.map((c) => ({ id: c.id, name: c.name })),
      }));
      return chapters;
    },
    initialData: initial,
  });
}

/** 登录用户信息：null 表示未登录（对应 AppStorage wanLogged/wanUser） */
export function useUser() {
  return useQuery<User | null>({
    queryKey: ["wan", "user"],
    queryFn: async (): Promise<User | null> => {
      const result = await apiWanGet<unknown>("/user/lg/userinfo/json");
      // -1001 未登录 → null（对应鸿蒙 fetchUserInfo 失效清本地）
      if (result.errorCode === -1001) {
        return null;
      }
      if (result.errorCode !== 0) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      const dto = userInfoPageDtoSchema.parse(result.data);
      if (!dto.userInfo) {
        return null;
      }
      const user: User = {
        id: dto.userInfo.id,
        username: dto.userInfo.username,
        nickname: dto.userInfo.nickname,
        email: dto.userInfo.email,
        icon: dto.userInfo.icon,
        coinCount: dto.coinInfo?.coinCount ?? dto.userInfo.coinCount,
        level: dto.coinInfo?.level ?? 0,
        rank: dto.coinInfo?.rank ?? 0,
      };
      return user;
    },
  });
}

/** 登录 mutation：成功后失效用户缓存（代理已推进 wan_auth cookie） */
export function useLogin() {
  const queryClient = useQueryClient();
  const t = useTranslations();
  return useMutation({
    mutationFn: async ({ username, password }: { username: string; password: string }) => {
      const result = await apiWanForm<unknown>("/user/login", {
        username,
        password,
      });
      if (result.errorCode !== 0) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      return userDtoSchema.parse(result.data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["wan", "user"] });
    },
    onError: (error) => {
      toast.error(friendlyWanError(error, (key) => t(key)));
    },
  });
}

/** 注册 mutation：注册即登录（服务端直接下发 cookie），成功后失效用户缓存 */
export function useRegister() {
  const queryClient = useQueryClient();
  const t = useTranslations();
  return useMutation({
    mutationFn: async ({
      username,
      password,
      repassword,
    }: {
      username: string;
      password: string;
      repassword: string;
    }) => {
      const result = await apiWanForm<unknown>("/user/register", {
        username,
        password,
        repassword,
      });
      if (result.errorCode !== 0) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      return userDtoSchema.parse(result.data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["wan", "user"] });
    },
    onError: (error) => {
      toast.error(friendlyWanError(error, (key) => t(key)));
    },
  });
}

/** 退出 mutation：代理合并空 cookie 自动清除 wan_auth */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async () => {
      await apiWan("/user/logout/json", { method: "GET" });
    },
    onSettled: async () => {
      // 对应鸿蒙「请求失败也照样清本地」：无论成败都重置登录态
      queryClient.setQueryData(["wan", "user"], null);
      await queryClient.invalidateQueries({ queryKey: ["wan", "user"] });
      router.push("/mine");
    },
  });
}
