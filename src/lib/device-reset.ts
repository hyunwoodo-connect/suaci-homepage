// 서버가 refresh 를 모두 초기화하면(suaci-api scripts/reset-refresh.mjs) 이 기기에 남은 기록도 비운다 —
// 비우지 않으면 옛 차림이 다시 계정으로 올라가고, 깬 게임이 그대로 붙어 있다. 소리 끄기 같은 설정과 로그인은 두고 간다

import { LEGACY_KEY } from "@/lib/avatar/legacy-record";
import { AVATAR_KEY } from "@/lib/avatar/record";
import { PLAY_KEY } from "@/lib/play-record";
import { PRIZES_KEY } from "@/lib/prize-box";
import { forgetClaim } from "@/lib/refresh-claim-mark";

/** 이 기기가 마지막으로 따른 초기화의 때(UTC 밀리초) */
export const RESET_KEY = "suaci.refresh.reset";

const RECORDS = [AVATAR_KEY, LEGACY_KEY, PLAY_KEY, PRIZES_KEY];

/** 아직 따르지 않은 초기화면 이 기기의 refresh 기록을 비운다. 비웠으면 true */
export function followReset(resetAt: number | undefined): boolean {
  if (resetAt === undefined) return false;
  try {
    const followed = localStorage.getItem(RESET_KEY);
    if (Number(followed) >= resetAt) return false;
    for (const key of RECORDS) localStorage.removeItem(key);
    localStorage.setItem(RESET_KEY, `${resetAt}`);
  } catch {
    // 저장을 막아 둔 브라우저 — 비울 것도 없다
    return false;
  }
  forgetClaim();
  return true;
}
