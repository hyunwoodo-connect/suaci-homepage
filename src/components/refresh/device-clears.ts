import { useSyncExternalStore } from "react";

import { readClear } from "@/lib/play-record";
import type { EventSummary } from "@/types";

import { formatRankValue } from "./rank-format";

/** 이 기기에 남은 기록에서 읽은 값을 화면에 쓴다 — 게임을 깨고 돌아오면 다시 읽는다. 서버가 그릴 때는 `blank` 다 */
export function useDeviceClears<T extends string | boolean>(read: () => T, blank: T): T {
  return useSyncExternalStore(subscribe, read, () => blank);
}

/** 그 게임을 이 기기에서 그날(KST, YYYYMMDD) 깼나. 기록의 시각은 +09:00 로 적혀 있다 */
export function isClearedOn(eventId: string, kstDay: string): boolean {
  const day = `${kstDay.slice(0, 4)}-${kstDay.slice(4, 6)}-${kstDay.slice(6)}`;
  return readClear(eventId)?.lastDtm.startsWith(day) ?? false;
}

/** 내 기록 한 마디: 점수로 겨루는 게임은 최고 점수, 나머지는 가장 빠른 시간. 기록이 없으면 null */
export function recordOf(event: EventSummary): string | null {
  const clear = readClear(event.eventId);
  if (event.play?.rank === "score" && clear?.bestScore !== undefined)
    return formatRankValue("score", clear.bestScore);
  const seconds = clear?.bestSeconds;
  return seconds === undefined ? null : formatRankValue("seconds", seconds);
}

/* ─── 내부 ─────────────────────────── */

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}
