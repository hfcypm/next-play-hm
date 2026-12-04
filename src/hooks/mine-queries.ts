"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { apiWanData, apiWanForm } from "@/lib/wan/api-client";
import { wanEndpoints } from "@/lib/wan/endpoints";
import { WanError } from "@/lib/wan/error";
import { friendlyWanError } from "@/lib/wan/error-message";
import { toArticle, toCollectArticle } from "@/lib/wan/mappers/article";
import { toCoinRankEntry, toCoinRecord } from "@/lib/wan/mappers/user";
import type {
  Article,
  CoinRankEntry,
  CoinRecord,
  CollectArticle,
  PageData,
} from "@/lib/wan/models";
import {
  coinPageDtoSchema,
  coinRankPageDtoSchema,
  collectPageDtoSchema,
  mySharePageDtoSchema,
} from "@/lib/wan/types";

/*
 * 「我的」页账号数据 hooks（积分明细 / 我的收藏 / 我的分享 / 积分排行榜）。
 *
 * 与 wan-queries.ts 的列表 hooks 同一套语义：分页游标、signal 透传、空页封口；
 * 区别是积分 / 收藏 / 分享三者都是用户态接口 —— 走 /api/wan 代理（恒 no-store、带会话），并且
 * 全部挂在同一个 queryKey 前缀下：登录 / 登出时整体 removeQueries，
 * 避免上一个账号的缓存被下一个账号看到（跨账号串数据）。
 *
 * 首屏数据可由 RSC 预取注入（initial）；预取失败 / 未登录时 initial 为 undefined，
 * 这里照常经代理取数 —— 客户端始终是唯一真相，SSR 只是首屏优化。
 *
 * 积分排行榜是公开数据（不带会话），单独挂 queryKey：登出不必清，登录也不必重拉。
 */

/** 账号数据 queryKey 前缀（登录 / 登出时整体清除） */
export const MINE_QUERY_PREFIX = ["wan", "mine"] as const;
/** 积分排行榜 queryKey（公开数据，与账号无关） */
export const COIN_RANK_QUERY_KEY = ["wan", "coin-rank"] as const;

// 空 datas 视为到底（与 wan-queries 一致，防触底死循环）
function pageHasNext(last: PageData<unknown> | undefined): boolean {
  return last !== undefined && !last.over && last.items.length > 0;
}

function initialData<T>(initial: PageData<T> | undefined, firstPage: number) {
  return initial !== undefined ? { pages: [initial], pageParams: [firstPage] } : undefined;
}

/** 积分明细（page 从 1 起；不传 page_size） */
export function useCoinRecords(initial?: PageData<CoinRecord>) {
  return useInfiniteQuery({
    queryKey: [...MINE_QUERY_PREFIX, "coins"],
    queryFn: async ({ pageParam, signal }): Promise<PageData<CoinRecord>> => {
      const dto = await apiWanData(coinPageDtoSchema, wanEndpoints.coinList(pageParam), { signal });
      return { items: dto.datas.map(toCoinRecord), over: dto.over, total: dto.total };
    },
    initialPageParam: 1,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    initialData: initialData(initial, 1),
  });
}

/** 积分排行榜（page 从 1 起；公开接口） */
export function useCoinRank(initial?: PageData<CoinRankEntry>) {
  return useInfiniteQuery({
    queryKey: COIN_RANK_QUERY_KEY,
    queryFn: async ({ pageParam, signal }): Promise<PageData<CoinRankEntry>> => {
      const dto = await apiWanData(coinRankPageDtoSchema, wanEndpoints.coinRank(pageParam), {
        signal,
      });
      return { items: dto.datas.map(toCoinRankEntry), over: dto.over, total: dto.total };
    },
    initialPageParam: 1,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    initialData: initialData(initial, 1),
  });
}

/** 我的收藏（page 从 0 起） */
export function useCollectArticles(initial?: PageData<CollectArticle>) {
  return useInfiniteQuery({
    queryKey: [...MINE_QUERY_PREFIX, "collect"],
    queryFn: async ({ pageParam, signal }): Promise<PageData<CollectArticle>> => {
      const dto = await apiWanData(collectPageDtoSchema, wanEndpoints.collectList(pageParam), {
        signal,
      });
      return { items: dto.datas.map(toCollectArticle), over: dto.over, total: dto.total };
    },
    initialPageParam: 0,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    initialData: initialData(initial, 0),
  });
}

/** 我的分享（page 从 1 起） */
export function useMyShares(initial?: PageData<Article>) {
  return useInfiniteQuery({
    queryKey: [...MINE_QUERY_PREFIX, "shares"],
    queryFn: async ({ pageParam, signal }): Promise<PageData<Article>> => {
      const dto = await apiWanData(mySharePageDtoSchema, wanEndpoints.myShares(pageParam), {
        signal,
      });
      return {
        items: dto.shareArticles.datas.map(toArticle),
        over: dto.shareArticles.over,
        total: dto.shareArticles.total,
      };
    },
    initialPageParam: 1,
    getNextPageParam: (last, _allPages, lastPageParam) =>
      pageHasNext(last) ? lastPageParam + 1 : undefined,
    initialData: initialData(initial, 1),
  });
}

// —— 写操作（收藏 / 分享管理）——

/** 表单 POST + 业务码判定：errorCode 非 0 抛 WanError(business)，交由 mutation 的 onError 提示 */
async function postForm(path: string, form: Record<string, string>): Promise<void> {
  const result = await apiWanForm<unknown>(path, form);
  if (result.errorCode !== 0) {
    throw WanError.business(result.errorCode, result.errorMsg);
  }
}

/** 写操作公共尾部：成功失效对应列表并提示，失败给友好文案 */
function useMineMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<void>,
  invalidateKey: QueryKey,
  successKey: string,
) {
  const queryClient = useQueryClient();
  const t = useTranslations();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      // 重新拉取列表：取消收藏 / 删除分享后服务端才是真相，不能只在本地删一条
      await queryClient.invalidateQueries({ queryKey: invalidateKey });
      toast.success(t(successKey));
    },
    onError: (error) => {
      toast.error(friendlyWanError(error, (key) => t(key)));
    },
  });
}

/**
 * 取消收藏（我的收藏列表内）：id 是收藏记录 id，originId 是收藏前原文章的 id。
 * 上游要求表单提交；成功后失效收藏列表。
 */
export function useUncollect() {
  return useMineMutation(
    ({ id, originId }: { id: number; originId: number }) =>
      postForm(wanEndpoints.uncollect(id), { originId: String(originId) }),
    [...MINE_QUERY_PREFIX, "collect"],
    "mine.uncollectSuccess",
  );
}

/** 删除我的分享：成功后失效分享列表 */
export function useDeleteShare() {
  return useMineMutation(
    ({ id }: { id: number }) => postForm(wanEndpoints.deleteShare(id), {}),
    [...MINE_QUERY_PREFIX, "shares"],
    "mine.shareDeleteSuccess",
  );
}

/**
 * 新增分享（title / link 表单）。
 * 上游说明：CSDN、简书等链接会直接过审进广场，其余链接只在「我的分享」可见 —— 两种情况都会进列表。
 */
export function useAddShare() {
  return useMineMutation(
    ({ title, link }: { title: string; link: string }) =>
      postForm(wanEndpoints.addShare(), { title, link }),
    [...MINE_QUERY_PREFIX, "shares"],
    "mine.shareAddSuccess",
  );
}
