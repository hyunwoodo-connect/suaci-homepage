"use client";

import { useEffect, useState } from "react";

import { refreshApi } from "@/lib/api/refresh";
import type { LuckyBoard } from "@/types";

import { onReturn } from "./useLucky";

const KST_AHEAD_MS = 9 * 60 * 60 * 1000;

/** 오늘의 세 판과 뽑기의 규칙. 서버가 그린 뒤로 날이 바뀌었거나 그때 받지 못했으면 새로 받는다 */
export function useLuckyBoard(drawn: LuckyBoard | null): LuckyBoard | null {
  const [fresh, setFresh] = useState<LuckyBoard | null>(null);
  const board = fresh ?? drawn;
  const kstDay = board?.kstDay;

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      if (document.hidden || kstToday() === kstDay) return;
      refreshApi
        .luckyBoard()
        .then((next) => {
          if (!cancelled) setFresh(next);
        })
        .catch(() => {});
    };
    check();
    const stop = onReturn(check);
    return () => {
      cancelled = true;
      stop();
    };
  }, [kstDay]);

  return board;
}

/* ─── 내부 ─────────────────────────── */

/** 지금의 KST 날짜(YYYYMMDD) */
function kstToday(): string {
  const shifted = Date.now() + KST_AHEAD_MS;
  return new Date(shifted).toISOString().slice(0, 10).replaceAll("-", "");
}
