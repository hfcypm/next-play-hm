import { unstable_cache } from "next/cache";
import type { z } from "zod";
import { logger } from "@/lib/observability/logger";
import { WAN_PUBLIC_TAG, wanRequest, type WanCall, type WanRequestInit } from "../client";
import { wanEndpoints } from "../endpoints";
import { WanError } from "../error";
import { toArticle, toCollectArticle } from "../mappers/article";
import { toCoinRankEntry, toCoinRecord } from "../mappers/user";
import type { Article, CoinRankEntry, CoinRecord, CollectArticle, PageData } from "../models";
import {
  coinPageDtoSchema,
  coinRankPageDtoSchema,
  collectPageDtoSchema,
  mySharePageDtoSchema,
  WAN_ERROR_NOT_LOGIN,
  WAN_ERROR_SUCCESS,
} from "../types";

/*
 * 「我的」页服务端预取（对应鸿蒙 Mine 的用户数据，但走 RSC 首屏直出）。
 *
 * 与体系域（server/tree.ts）的区别：积分 / 收藏 / 分享三个接口是用户态（要带 wan_auth cookie），
 * 因此**不能**用 unstable_cache —— 登录态数据一旦进共享缓存就会串号。
 * 取而代之的策略是「SSR 只做首屏优化，客户端仍是唯一真相」：
 * - 三个请求并行发起、各自带独立预算（超时 / 失败 / 未登录一律返回 null，绝不抛错）
 * - 页面把 Promise 直接交给客户端组件（use(promise) + Suspense），首屏不等上游：
 *   外壳先出，数据到了再流式补上；预取失败时客户端经 /api/wan 自行重拉
 * - 恒 no-store，不写任何缓存
 *
 * 积分排行榜（/coin/rank）是公开数据，与登录态无关：可以进共享缓存（5 分钟），
 * 失败结果不写缓存（unstable_cache 只存成功结果），上游恢复后下一次请求即自愈。
 */

/** 单个预取请求的总预算（毫秒）：跨境回源偶尔很慢，首屏不能被拖住 */
export const MINE_PREFETCH_TIMEOUT_MS = 4_000;
/** 积分排行榜的共享缓存时长（秒）：积分与排名每天更新，5 分钟足够新 */
export const COIN_RANK_REVALIDATE_SECONDS = 300;

function sessionInit(authCookie: string): WanRequestInit {
  return {
    cookie: authCookie,
    cache: "no-store",
    // -1001（未登录 / 会话失效）不抛错：按「没有数据」处理，交给客户端决定怎么展示
    acceptBusinessCodes: [WAN_ERROR_NOT_LOGIN],
    timeoutMs: MINE_PREFETCH_TIMEOUT_MS,
    retries: 0,
  };
}

/** 包一层：业务码非 0 或任何异常都收敛为 null（预取永不 reject，页面永不 500） */
async function load<T>(name: string, run: () => Promise<WanCall<T>>): Promise<T | null> {
  try {
    const { result } = await run();
    return result.errorCode === WAN_ERROR_SUCCESS ? result.data : null;
  } catch (error) {
    const wan = WanError.from(error);
    logger.warn("wan.mine.prefetch_failed", { name, kind: wan.kind, message: wan.message });
    return null;
  }
}

function request<T>(schema: z.ZodType<T>, path: string, authCookie: string): Promise<WanCall<T>> {
  return wanRequest(schema, path, sessionInit(authCookie));
}

/** 积分明细（page 从 1 起；不传 page_size） */
export async function fetchCoinPage(
  authCookie: string,
  page = 1,
): Promise<PageData<CoinRecord> | null> {
  const dto = await load("coins", () =>
    request(coinPageDtoSchema, wanEndpoints.coinList(page), authCookie),
  );
  return dto === null
    ? null
    : { items: dto.datas.map(toCoinRecord), over: dto.over, total: dto.total };
}

/** 我的收藏（page 从 0 起） */
export async function fetchCollectPage(
  authCookie: string,
  page = 0,
): Promise<PageData<CollectArticle> | null> {
  const dto = await load("collect", () =>
    request(collectPageDtoSchema, wanEndpoints.collectList(page), authCookie),
  );
  return dto === null
    ? null
    : { items: dto.datas.map(toCollectArticle), over: dto.over, total: dto.total };
}

/** 我的分享（page 从 1 起） */
export async function fetchMyShares(
  authCookie: string,
  page = 1,
): Promise<PageData<Article> | null> {
  const dto = await load("shares", () =>
    request(mySharePageDtoSchema, wanEndpoints.myShares(page), authCookie),
  );
  return dto === null
    ? null
    : {
        items: dto.shareArticles.datas.map(toArticle),
        over: dto.shareArticles.over,
        total: dto.shareArticles.total,
      };
}

/** 积分排行榜（page 从 1 起）：公开接口，不带 cookie；失败抛错 → 不写缓存 */
async function loadCoinRank(page: number): Promise<PageData<CoinRankEntry>> {
  const { result } = await wanRequest(coinRankPageDtoSchema, wanEndpoints.coinRank(page), {
    timeoutMs: MINE_PREFETCH_TIMEOUT_MS,
    retries: 0,
  });
  const dto = result.data;
  return { items: dto.datas.map(toCoinRankEntry), over: dto.over, total: dto.total };
}

/** 积分排行榜：公开内容，全用户共享（5 分钟）；page 作为参数进入缓存键 */
const cachedCoinRank = unstable_cache(loadCoinRank, ["wan", "coin-rank"], {
  revalidate: COIN_RANK_REVALIDATE_SECONDS,
  tags: [WAN_PUBLIC_TAG],
});

/**
 * 积分排行榜预取：与用户态预取同一套语义 —— 永不 reject（失败 / 超时 / 业务码非 0 一律 null），
 * 页面把 Promise 直传客户端组件。失败结果不会进缓存（unstable_cache 只存成功结果）。
 */
export async function fetchCoinRank(page = 1): Promise<PageData<CoinRankEntry> | null> {
  try {
    return await cachedCoinRank(page);
  } catch (error) {
    const wan = WanError.from(error);
    logger.warn("wan.mine.prefetch_failed", { name: "rank", kind: wan.kind, message: wan.message });
    return null;
  }
}
