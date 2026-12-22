"use client";

import { useEffect, useSyncExternalStore } from "react";

import { useAuth } from "@/lib/auth/auth-context";
import {
  loadRefresh,
  refreshSnapshot,
  serverRefreshSnapshot,
  subscribeRefresh,
} from "@/lib/refresh-state";
import type { RefreshSnapshot } from "@/lib/refresh-state";

/**
 * refresh 의 지금 상태(잠긴 옷 · 내 포인트와 옷)를 읽는다. 로그인 상태가 정해지거나 바뀔 때마다 다시 받아 온다 —
 * 로그아웃하면 내 것이 비고, 로그인하면 채워진다. 여러 칸이 같이 불러도 한 번만 간다
 */
export function useRefresh(): RefreshSnapshot {
  const { status } = useAuth();
  useEffect(() => {
    if (status !== "loading") void loadRefresh();
  }, [status]);
  return useSyncExternalStore(subscribeRefresh, refreshSnapshot, serverRefreshSnapshot);
}
