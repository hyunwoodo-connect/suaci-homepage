"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiClientError } from "@/lib/api/errors";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import { addOwned, patchBalance } from "@/lib/refresh-state";
import type { LuckyDraw, LuckyPrize, MyLucky } from "@/types";

/** 못 한 까닭: 잠깐 겹쳤다 · 받지 못했다 */
type LuckyTrouble = "busy" | "failed";

/** 뽑기·상자의 지금과 누를 수 있는 것 */
export interface LuckyControl {
  /** 내 것. 손님이거나 아직 받지 못했으면 null */
  mine: MyLucky | null;
  isGuest: boolean;
  isBusy: boolean;
  trouble: LuckyTrouble | null;
  pull(pay: "points" | "ticket"): Promise<LuckyPrize | null>;
  go(): Promise<void>;
  open(): Promise<LuckyPrize | null>;
}

/**
 * 뽑기와 오늘의 상자. 결과는 늘 서버가 정하고 여기서는 부르고 받아 적기만 한다 — 포인트와 옷은 refresh 의 다른 칸에도 바로 반영한다.
 * 답을 잃은 뽑기는 같은 키로 다시 불러 두 번 내지 않는다. 게임을 깨고 돌아오면 다시 받는다
 */
export function useLucky(): LuckyControl {
  const { status } = useAuth();
  const [mine, setMine] = useState<MyLucky | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [trouble, setTrouble] = useState<LuckyTrouble | null>(null);
  /** 아직 답을 받지 못한 뽑기 */
  const pending = useRef<{ key: string; pay: "points" | "ticket" } | null>(null);
  const isMember = status === "authenticated";

  useEffect(() => {
    if (!isMember) return;
    let cancelled = false;
    const load = () => {
      refreshApi
        .lucky()
        .then((next) => {
          if (!cancelled) setMine(next);
        })
        .catch(() => {});
    };
    load();
    const onBack = (e: PageTransitionEvent) => {
      if (e.persisted) load();
    };
    window.addEventListener("pageshow", onBack);
    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", onBack);
    };
  }, [isMember]);

  const adopt = useCallback((next: MyLucky) => {
    setMine(next);
    patchBalance(next.balance);
  }, []);

  // 하나씩만 부른다. 못 하면 까닭을 남기고 지금 것을 다시 받는다
  async function run<T>(job: () => Promise<T>): Promise<T | null> {
    if (isBusy) return null;
    setIsBusy(true);
    setTrouble(null);
    try {
      return await job();
    } catch (err) {
      const isRefused = err instanceof ApiClientError && err.status < 500;
      if (isRefused) pending.current = null;
      const why = isRefused ? "busy" : "failed";
      setTrouble(why);
      await refreshApi
        .lucky()
        .then(adopt)
        .catch(() => {});
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  function take({ prize, mine: next }: LuckyDraw): LuckyPrize {
    adopt(next);
    if (prize.kind === "item") addOwned([prize.item]);
    return prize;
  }

  return {
    mine: isMember ? mine : null,
    isGuest: status === "anonymous",
    isBusy,
    trouble,
    pull: (pay) =>
      run(async () => {
        const waiting = pending.current?.pay === pay ? pending.current : { key: newKey(), pay };
        pending.current = waiting;
        const drawn = await refreshApi.pull(waiting.key, pay);
        pending.current = null;
        return take(drawn);
      }),
    async go() {
      if (!mine) return;
      const { kstDay, goes } = mine.chest;
      await run(async () => {
        const next = await refreshApi.goChest(kstDay, goes);
        adopt(next);
      });
    },
    async open() {
      if (!mine) return null;
      const { kstDay } = mine.chest;
      return run(async () => {
        const drawn = await refreshApi.openChest(kstDay);
        return take(drawn);
      });
    },
  };
}

/* ─── 내부 ─────────────────────────── */

function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
