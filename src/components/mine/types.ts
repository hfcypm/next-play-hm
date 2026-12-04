import type { PageData } from "@/lib/wan/models";

/*
 * RSC 预取结果 → 客户端组件的传递形态：
 * - Promise：服务端发起、客户端用 use() 在 Suspense 边界内接住（流式首屏，不阻塞外壳）
 * - null：服务端没有会话 cookie，未发起预取 —— 客户端照常经 /api/wan 取数
 * 预取函数永不 reject（失败 / 超时 / -1001 一律 resolve 为 null），所以这里没有错误分支。
 */

export type Prefetched<T> = Promise<PageData<T> | null> | null;

/** 当前登录用户在排行榜里的定位（只取展示需要的两项） */
export interface MineUserRef {
  userId: number;
  rank: number;
}
