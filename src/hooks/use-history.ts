"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  clearVisits,
  getHistorySnapshot,
  getServerHistorySnapshot,
  removeVisit,
  subscribeHistory,
} from "@/lib/history";

/*
 * 浏览足迹 hook（本地数据）：
 * - 用 useSyncExternalStore 订阅 localStorage 快照，不靠 effect + setState 读本地存储
 * - ready：服务端 / 水合首帧恒为 false（渲染骨架），水合后才读真实数据，避免水合不一致
 */

const readySnapshot = (): boolean => true;
const notReadySnapshot = (): boolean => false;

export function useHistory() {
  const entries = useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getServerHistorySnapshot,
  );
  const ready = useSyncExternalStore(subscribeHistory, readySnapshot, notReadySnapshot);

  const clear = useCallback(() => {
    clearVisits();
  }, []);
  const remove = useCallback((link: string) => {
    removeVisit(link);
  }, []);

  return { entries, ready, clear, remove };
}
