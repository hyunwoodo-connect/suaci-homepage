import { useSyncExternalStore } from "react";

import { hasAnyClear } from "@/lib/play-record";

/** 이 기기에서 게임을 하나라도 깼나 — 손님에게 로그인은 첫 판을 깬 뒤에 권한다. 서버가 그릴 때는 아직이다 */
export function useHasCleared(): boolean {
  return useSyncExternalStore(subscribe, hasAnyClear, () => false);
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
