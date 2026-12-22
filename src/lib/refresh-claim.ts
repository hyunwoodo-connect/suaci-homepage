// 손님일 때 이 기기가 받아 둔 포인트와 옷을, 로그인한 뒤 한 번 계정으로 옮긴다. 옮길 것이 없어도 서버는 0 으로 답한다 —
// 그래서 탭마다 한 번만 묻는다(다시 물어도 두 번 옮겨지지는 않는다: 서버가 옮긴 판을 기기 쪽에서 지운다)

import { refreshApi } from "@/lib/api/refresh";
import { clearItems } from "@/lib/prize-box";
import { touchRefresh } from "@/lib/refresh-state";
import type { ClaimedPlays } from "@/types";

const CLAIMED_KEY = "suaci.claimed";

/** 이 탭에서 그 회원으로 아직 묻지 않았으면 옮긴다. 옮긴 것이 있으면 그 결과, 없거나 실패하면 null(실패는 다음에 다시 묻는다) */
export async function claimHeldOnce(userId: string): Promise<ClaimedPlays | null> {
  if (readClaimed() === userId) return null;
  try {
    const claimed = await refreshApi.claim();
    writeClaimed(userId);
    // 손님 때 받은 옷은 이제 계정에 있다(옮길 수 없던 것은 서버에도 없다) — 이 기기의 기록은 비운다
    clearItems();
    touchRefresh();
    return claimed.plays > 0 ? claimed : null;
  } catch {
    return null;
  }
}

/** 손님으로 새로 받은 것이 생겼다 — 다음 로그인 때 다시 옮기게 한다(같은 탭에서 로그아웃하고 논 사람) */
export function forgetClaim(): void {
  try {
    sessionStorage.removeItem(CLAIMED_KEY);
  } catch {
    // 저장을 막아 둔 브라우저 — 적어 둔 것도 없다
  }
}

/* ─── 내부 ─────────────────────────── */

function readClaimed(): string | null {
  try {
    return sessionStorage.getItem(CLAIMED_KEY);
  } catch {
    return null;
  }
}

function writeClaimed(userId: string): void {
  try {
    sessionStorage.setItem(CLAIMED_KEY, userId);
  } catch {
    // 저장을 막아 둔 브라우저 — 다음에 또 묻는다(서버가 0 으로 답한다)
  }
}
