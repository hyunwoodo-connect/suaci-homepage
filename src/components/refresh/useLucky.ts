"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiClientError, isAuthRequired } from "@/lib/api/errors";
import { refreshApi } from "@/lib/api/refresh";
import { useAuth } from "@/lib/auth/auth-context";
import { addOwned, patchBalance } from "@/lib/refresh-state";
import type { LuckyPrize, MyLucky } from "@/types";

/** 못 한 까닭: 잠깐 겹쳤다 · 답을 받지 못했다 · 포인트나 뽑기권이 모자랐다 */
type LuckyWhy = "busy" | "failed" | "poor";

/** 무엇을 하다 막혔나 — 그 칸에만 알린다. load 는 내 것을 받아 오는 것 */
type LuckyPlace = "chest" | "capsule" | "load";

interface LuckyTrouble {
  why: LuckyWhy;
  at: LuckyPlace;
}

/** 답을 받지 못한 뽑기: 부른 키와 낸 것 */
interface PendingPull {
  key: string;
  pay: "points" | "ticket";
}

/** 뽑기·상자의 지금과 누를 수 있는 것 */
export interface LuckyControl {
  /** 내 것. 손님이거나 아직 받지 못했으면 null */
  mine: MyLucky | null;
  isGuest: boolean;
  isBusy: boolean;
  trouble: LuckyTrouble | null;
  /** 답을 받지 못한 뽑기가 있다 — 다시 누르면 그 결과가 온다(또 내지 않는다) */
  hasPending: boolean;
  /** 내 것을 다시 받는다 */
  reload(): void;
  pull(pay: "points" | "ticket"): Promise<LuckyPrize | null>;
  /** GO 를 부른 뒤의 내 것. 못 불렀으면 null */
  go(): Promise<MyLucky | null>;
  open(): Promise<LuckyPrize | null>;
}

/**
 * 뽑기와 오늘의 상자. 결과는 늘 서버가 정하고 여기서는 부르고 받아 적기만 한다 — 포인트와 옷은 refresh 의 다른 칸에도 바로 반영한다.
 * 답을 잃은 뽑기는 처음 부른 그대로(키도 낸 것도) 다시 불러 두 번 내지 않고, 답을 잃은 상자는 다시 받은 내 것에서 결과를 꺼낸다.
 * 게임을 깨고 돌아오거나 화면으로 돌아오면 다시 받는다
 */
export function useLucky(): LuckyControl {
  const { status, recheckSession } = useAuth();
  const [mine, setMine] = useState<MyLucky | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [trouble, setTrouble] = useState<LuckyTrouble | null>(null);
  const [pending, setPending] = useState<PendingPull | null>(null);
  const isMember = status === "authenticated";

  const adopt = useCallback((next: MyLucky) => {
    setMine(next);
    patchBalance(next.balance);
  }, []);

  useEffect(() => {
    if (!isMember) return;
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      refreshApi
        .lucky()
        .then((next) => {
          if (cancelled) return;
          setMine(next);
          setTrouble((now) => (now?.at === "load" ? null : now));
        })
        .catch((err) => {
          if (cancelled) return;
          if (isAuthRequired(err)) void recheckSession();
          else setTrouble({ why: "failed", at: "load" });
        });
    };
    load();
    const stop = onReturn(load);
    window.addEventListener(TICKETS_EVENT, load);
    return () => {
      cancelled = true;
      stop();
      window.removeEventListener(TICKETS_EVENT, load);
    };
  }, [isMember, recheckSession]);

  // 하나씩만 부른다. 못 하면 까닭을 남기고 지금 것을 다시 받는다 — 거기에 결과가 있으면(rescue) 그것을 준다
  async function run<T>(
    at: LuckyPlace,
    job: () => Promise<T>,
    rescue: (now: MyLucky) => T | null = () => null,
  ): Promise<T | null> {
    if (isBusy) return null;
    setIsBusy(true);
    setTrouble(null);
    try {
      return await job();
    } catch (err) {
      // 너무 잦다(429)는 앞서 부른 뽑기가 어떻게 됐는지 알려 주지 않는다 — 키를 버리면 또 내게 된다
      const isRefused = err instanceof ApiClientError && err.status < 500 && err.status !== 429;
      if (isRefused) setPending(null);
      // 로그인이 풀렸다 — 손님 화면으로 넘어간다
      if (isAuthRequired(err)) {
        void recheckSession();
        return null;
      }
      const why = whyOf(err);
      setTrouble({ why, at });
      const now = await refreshApi.lucky().catch(() => null);
      if (!now) return null;
      adopt(now);
      const saved = rescue(now);
      if (saved !== null) setTrouble(null);
      return saved;
    } finally {
      setIsBusy(false);
    }
  }

  function take(prize: LuckyPrize): LuckyPrize {
    if (prize.kind === "item") addOwned([prize.item]);
    return prize;
  }

  return {
    mine: isMember ? mine : null,
    isGuest: status === "anonymous",
    isBusy,
    trouble,
    hasPending: pending !== null,
    reload() {
      void run("load", async () => {
        const now = await refreshApi.lucky();
        adopt(now);
      });
    },
    pull: (pay) =>
      run("capsule", async () => {
        const asked = pending ?? { key: newKey(), pay };
        setPending(asked);
        const drawn = await refreshApi.pull(asked.key, asked.pay);
        setPending(null);
        adopt(drawn.mine);
        return take(drawn.prize);
      }),
    async go() {
      if (!mine) return null;
      const { kstDay, goes } = mine.chest;
      return run(
        "chest",
        async () => {
          const next = await refreshApi.goChest(kstDay, goes);
          adopt(next);
          return next;
        },
        // 답만 잃었고 GO 는 이미 불렸다 — 실패라고 하면 한 번 더 걸게 된다
        (now) => (now.chest.kstDay === kstDay && now.chest.goes > goes ? now : null),
      );
    },
    async open() {
      if (!mine) return null;
      const { kstDay } = mine.chest;
      return run(
        "chest",
        async () => {
          const drawn = await refreshApi.openChest(kstDay);
          adopt(drawn.mine);
          return take(drawn.prize);
        },
        ({ chest }) => (chest.kstDay === kstDay && chest.prize ? take(chest.prize) : null),
      );
    },
  };
}

/** 밖에서 뽑기권이 생겼다(도전장 선물) — 내 것을 다시 받게 알린다 */
export const TICKETS_EVENT = "suaci:tickets";

/** 화면으로 돌아올 때마다(뒤로 가기로 되살아났거나 다른 탭에서 왔거나) 부른다. 돌려준 것을 부르면 그만둔다 */
export function onReturn(job: () => void): () => void {
  const onShow = (e: PageTransitionEvent) => {
    if (e.persisted) job();
  };
  window.addEventListener("pageshow", onShow);
  document.addEventListener("visibilitychange", job);
  return () => {
    window.removeEventListener("pageshow", onShow);
    document.removeEventListener("visibilitychange", job);
  };
}

/* ─── 내부 ─────────────────────────── */

function whyOf(err: unknown): LuckyWhy {
  if (!(err instanceof ApiClientError) || err.status >= 500) return "failed";
  const isPoor = err.code === "POINTS_INSUFFICIENT" || err.code === "LUCKY_NO_TICKET";
  return isPoor ? "poor" : "busy";
}

function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
