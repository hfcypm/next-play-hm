"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { toast } from "sonner";
import { apiWan, apiWanData, apiWanForm, apiWanGet } from "@/lib/wan/api-client";
import { WanError } from "@/lib/wan/error";
import { friendlyWanError } from "@/lib/wan/error-message";
import { wanEndpoints } from "@/lib/wan/endpoints";
import { toArticle } from "@/lib/wan/mappers/article";
import { toBanners } from "@/lib/wan/mappers/banner";
import { toProjectItem, toProjectTabs } from "@/lib/wan/mappers/project";
import { toTreeChapters } from "@/lib/wan/mappers/tree";
import { toUser } from "@/lib/wan/mappers/user";
import { toWxChapters } from "@/lib/wan/mappers/wxarticle";
import type {
  Article,
  Banner,
  PageData,
  ProjectItem,
  ProjectTab,
  TreeChapter,
  User,
  WxChapter,
} from "@/lib/wan/models";
import { MINE_QUERY_PREFIX } from "./mine-queries";
import {
  articlePageDtoSchema,
  bannerListSchema,
  projectPageDtoSchema,
  projectTabListSchema,
  treeDtoSchema,
  userInfoPageDtoSchema,
  userDtoSchema,
  wxChapterListSchema,
  WAN_ERROR_NOT_LOGIN,
} from "@/lib/wan/types";

/*
 * 客户端数据 hooks：复刻鸿蒙 4 个 ViewModel 的状态语义。
 * - useInfiniteQuery 承担分页游标/竞态隔离/双守卫（hasNextPage && !isFetchingNextPage），
 *   cid 进 queryKey：切分类天然竞态隔离（对应 ProjectViewModel 的迟到响应丢弃）
 * - banner 失败静默降级为空数组（对应 HomeViewModel 的降级策略）
 * - 文章失败保留旧列表（TanStack Query 错误时不清空 data），仅空列表时展示错误态
 * - queryFn 全部把 TanStack 的 signal 传给 api-client：卸载 / 切 key 时在途请求立即中止
 * - 端点来自 endpoints.ts、映射来自 mappers/：与 RSC 预取共用同一套定义
 */

/** useInfiniteQuery 的单页数据形状（items + over 封口标记 + 可选总数）；定义在 models.ts，与 RSC 预取共用 */
export type { PageData };

async function fetchArticlePage(page: number, signal: AbortSignal): Promise<PageData<Article>> {
  const dto = await apiWanData(articlePageDtoSchema, wanEndpoints.articleList(page), { signal });
  return { items: dto.datas.map(toArticle), over: dto.over };
}

async function fetchProjectPage(
  cid: number,
  page: number,
  signal: AbortSignal,
): Promise<PageData<ProjectItem>> {
  const dto = await apiWanData(projectPageDtoSchema, wanEndpoints.projectList(cid, page), {
    signal,
  });
  return { items: dto.datas.map(toProjectItem), over: dto.over };
}

async function fetchWxArticlePage(
  id: number,
  page: number,
  signal: AbortSignal,
): Promise<PageData<Article>> {
  const dto = await apiWanData(articlePageDtoSchema, wanEndpoints.wxArticleList(id, page), {
    signal,
  });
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
    queryFn: ({ pageParam, signal }) => fetchArticlePage(pageParam, signal),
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
    queryFn: async ({ signal }) => {
      try {
        const dto = await apiWanData(bannerListSchema, wanEndpoints.banners(), { signal });
        return toBanners(dto);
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
    queryFn: async ({ signal }) => {
      const dto = await apiWanData(projectTabListSchema, wanEndpoints.projectTabs(), { signal });
      return toProjectTabs(dto);
    },
    initialData: initial,
  });
}

/** 指定分类的项目列表（page 从 1 起） */
export function useProjectArticles(cid: number | null, initial?: PageData<ProjectItem>) {
  return useInfiniteQuery({
    queryKey: ["wan", "project", "list", cid],
    queryFn: ({ pageParam, signal }) => fetchProjectPage(cid as number, pageParam, signal),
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
    queryFn: async ({ signal }) => {
      const dto = await apiWanData(wxChapterListSchema, wanEndpoints.wxChapters(), { signal });
      return toWxChapters(dto);
    },
    initialData: initial,
  });
}

/** 公众号文章列表（page 从 1 起） */
export function useWxArticles(id: number | null, initial?: PageData<Article>) {
  return useInfiniteQuery({
    queryKey: ["wan", "wx", "list", id],
    queryFn: ({ pageParam, signal }) => fetchWxArticlePage(id as number, pageParam, signal),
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
    queryFn: async ({ signal }) => {
      const dto = await apiWanData(z.array(treeDtoSchema), wanEndpoints.tree(), { signal });
      return toTreeChapters(dto);
    },
    initialData: initial,
  });
}

/** 登录用户信息：null 表示未登录（对应 AppStorage wanLogged/wanUser） */
export function useUser() {
  return useQuery<User | null>({
    queryKey: ["wan", "user"],
    queryFn: async ({ signal }): Promise<User | null> => {
      const path = wanEndpoints.userInfo();
      const result = await apiWanGet<unknown>(path, { signal });
      // -1001 未登录 → null（对应鸿蒙 fetchUserInfo 失效清本地）
      if (result.errorCode === WAN_ERROR_NOT_LOGIN) {
        return null;
      }
      if (result.errorCode !== 0) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      const parsed = userInfoPageDtoSchema.safeParse(result.data);
      if (!parsed.success) {
        throw WanError.parse(`响应结构不符: ${path} ${parsed.error.message}`);
      }
      const dto = parsed.data;
      if (!dto.userInfo) {
        return null;
      }
      return toUser(dto.userInfo, {
        coinCount: dto.coinInfo?.coinCount ?? dto.userInfo.coinCount,
        level: dto.coinInfo?.level ?? 0,
        rank: dto.coinInfo?.rank ?? 0,
      });
    },
  });
}

function parseUserDto(data: unknown, path: string) {
  const parsed = userDtoSchema.safeParse(data);
  if (!parsed.success) {
    throw WanError.parse(`响应结构不符: ${path} ${parsed.error.message}`);
  }
  return parsed.data;
}

/** 登录 mutation：成功后失效用户缓存（代理已推进 wan_auth cookie） */
export function useLogin() {
  const queryClient = useQueryClient();
  const t = useTranslations();
  return useMutation({
    mutationFn: async ({ username, password }: { username: string; password: string }) => {
      const path = wanEndpoints.login();
      const result = await apiWanForm<unknown>(path, { username, password });
      if (result.errorCode !== 0) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      return parseUserDto(result.data, path);
    },
    onSuccess: async () => {
      // 账号换了：清掉上一个账号的「我的」页数据（积分 / 收藏 / 分享），再失效用户缓存
      queryClient.removeQueries({ queryKey: MINE_QUERY_PREFIX });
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
      const path = wanEndpoints.register();
      const result = await apiWanForm<unknown>(path, { username, password, repassword });
      if (result.errorCode !== 0) {
        throw WanError.business(result.errorCode, result.errorMsg);
      }
      return parseUserDto(result.data, path);
    },
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: MINE_QUERY_PREFIX });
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
      await apiWan(wanEndpoints.logout(), { method: "GET" });
    },
    onSettled: async () => {
      // 对应鸿蒙「请求失败也照样清本地」：无论成败都重置登录态
      queryClient.setQueryData(["wan", "user"], null);
      // 账号数据（积分 / 收藏 / 分享）一并清掉：登出后绝不能留在缓存里被下一个账号看到
      queryClient.removeQueries({ queryKey: MINE_QUERY_PREFIX });
      await queryClient.invalidateQueries({ queryKey: ["wan", "user"] });
      router.push("/mine");
      // 已在「我的」页时 push 同址未必重新取 RSC：显式刷新，让服务端按新会话重渲染
      //（登录卡片回到未登录态、账号数据区块随会话消失）
      router.refresh();
    },
  });
}
