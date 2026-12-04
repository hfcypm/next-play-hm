"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { apiWanData } from "@/lib/wan/api-client";
import { wanEndpoints } from "@/lib/wan/endpoints";
import { toArticle } from "@/lib/wan/mappers/article";
import { toCoinRecord } from "@/lib/wan/mappers/user";
import type { Article, CoinRecord, PageData } from "@/lib/wan/models";
import { articlePageDtoSchema, coinPageDtoSchema, mySharePageDtoSchema } from "@/lib/wan/types";

/*
 * 「我的」页账号数据 hooks（积分明细 / 我的收藏 / 我的分享）。
 *
 * 与 wan-queries.ts 的列表 hooks 同一套语义：分页游标、signal 透传、空页封口；
 * 区别是三者都是用户态接口 —— 走 /api/wan 代理（恒 no-store、带会话），并且
 * 全部挂在同一个 queryKey 前缀下：登录 / 登出时整体 removeQueries，
 * 避免上一个账号的缓存被下一个账号看到（跨账号串数据）。
 *
 * 首屏数据可由 RSC 预取注入（initial）；预取失败 / 未登录时 initial 为 undefined，
 * 这里照常经代理取数 —— 客户端始终是唯一真相，SSR 只是首屏优化。
 */

/** 账号数据 queryKey 前缀（登录 / 登出时整体清除） */
export const MINE_QUERY_PREFIX = ["wan", "mine"] as const;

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

/** 我的收藏（page 从 0 起） */
export function useCollectArticles(initial?: PageData<Article>) {
  return useInfiniteQuery({
    queryKey: [...MINE_QUERY_PREFIX, "collect"],
    queryFn: async ({ pageParam, signal }): Promise<PageData<Article>> => {
      const dto = await apiWanData(articlePageDtoSchema, wanEndpoints.collectList(pageParam), {
        signal,
      });
      return { items: dto.datas.map(toArticle), over: dto.over, total: dto.total };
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
