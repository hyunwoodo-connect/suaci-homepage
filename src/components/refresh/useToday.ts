"use client";

import { useEffect, useState } from "react";

import { togetherApi } from "@/lib/api/together";
import type { Today } from "@/types";

import { onReturn } from "./useLucky";

/** 날이 바뀌고 나서 다시 묻기까지(ms) — 이 기기의 시계가 조금 빨라도 새 날의 것을 받게 */
const AFTER_MIDNIGHT_MS = 1500;

/** 오늘의 한 판. 서버가 그린 것으로 시작해 화면이 뜨면, 게임을 깨고 돌아오면, 날이 바뀌면 새로 받는다 */
export function useToday(drawn: Today | null): Today | null {
  const [fresh, setFresh] = useState<Today | null>(null);
  /** 화면을 켜 둔 채 지나간 날의 수 — 늘면 다시 받는다 */
  const [nights, setNights] = useState(0);
  const today = fresh ?? drawn;
  const endsAt = today?.endsAt;

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      togetherApi
        .today()
        .then((next) => {
          if (!cancelled) setFresh(next);
        })
        .catch(() => {});
    };
    load();
    const stop = onReturn(load);
    return () => {
      cancelled = true;
      stop();
    };
  }, [nights]);

  useEffect(() => {
    if (endsAt === undefined) return;
    const left = endsAt - Date.now();
    if (left <= 0) return;
    const wait = left + AFTER_MIDNIGHT_MS;
    const timer = setTimeout(() => setNights((n) => n + 1), wait);
    return () => clearTimeout(timer);
  }, [endsAt]);

  return today;
}
