// 손님일 때 이 기기가 받아 둔 포인트와 옷을, 로그인한 뒤 한 번 계정으로 옮긴다. 옮길 것이 없어도 서버는 0 으로 답한다 —
// 그래서 탭마다 한 번만 묻는다(다시 물어도 두 번 옮겨지지는 않는다: 서버가 옮긴 판을 기기 쪽에서 지운다)

import { isNotFound } from "@/lib/api/errors";
import { refreshApi } from "@/lib/api/refresh";
import { togetherApi } from "@/lib/api/together";
import { dropChallenge, keptChallenge } from "@/lib/challenge";
import { clearItems } from "@/lib/prize-box";
import { readClaimed, writeClaimed } from "@/lib/refresh-claim-mark";
import { touchRefresh } from "@/lib/refresh-state";
import type { ClaimedPlays } from "@/types";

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

/**
 * 도전장을 받고 깬 뒤 가입했으면 선물을 받는다 → 받은 뽑기권 수(없으면 0). 손님 때의 판을 옮긴 뒤에 불러야 서버가 깬 것을 안다.
 * 누가 받을 수 있는지는 서버가 가린다. 답을 받으면 적어 둔 것을 지우고, 닿지 못하면 다음에 다시 묻는다
 */
export async function acceptKeptChallenge(userId: string): Promise<number> {
  const code = keptChallenge();
  if (!code || readClaimed() !== userId) return 0;
  try {
    const tickets = await togetherApi.accept(code);
    dropChallenge();
    return tickets;
  } catch (err) {
    if (isNotFound(err)) dropChallenge();
    return 0;
  }
}
