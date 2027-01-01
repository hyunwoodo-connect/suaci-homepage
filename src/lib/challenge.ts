// 친구의 도전장: 받은 링크(/refresh/{게임}?vs={코드})로 들어와 겨룬 일을 이 기기에 적어 둔다 — 그 뒤에 가입하면 둘 다 뽑기권을 받는다(서버가 가린다)

import { REFRESH_PATH } from "@/constants/site";
import type { PlayRecord, RecordKind } from "@/lib/compete";
import { gapBetween } from "@/lib/compete";

/** 도전장 코드가 실리는 주소의 칸 */
export const CHALLENGE_PARAM = "vs";

const CHALLENGE_KEY = "suaci.challenge";
/** 서버가 만드는 코드의 모양 — 주소에서 온 값이라 맞을 때만 쓴다 */
const CODE_PATTERN = /^[a-z0-9]{10}$/;

/** 승패: 이겼다 · 졌다 · 비겼다 */
export type DuelVerdict = "win" | "lose" | "tie";

/** 주소에서 읽은 값이 도전장 코드면 그대로, 아니면 undefined */
export function validChallengeCode(raw: unknown): string | undefined {
  return typeof raw === "string" && CODE_PATTERN.test(raw) ? raw : undefined;
}

/** 친구에게 보낼 주소 */
export function challengeUrl(origin: string, slug: string, code: string): string {
  return `${origin}${REFRESH_PATH}/${slug}?${CHALLENGE_PARAM}=${code}`;
}

/** 이번 기록을 친구의 기록과 견준다. 겨루는 것이 다르면(초와 점수) null */
export function judgeDuel(
  mine: PlayRecord,
  rival: { kind: RecordKind; value: number },
): DuelVerdict | null {
  const { kind, value } = mine;
  if (kind !== rival.kind) return null;
  if (gapBetween(kind, value, rival.value) === 0) return "tie";
  const isAhead = kind === "score" ? value > rival.value : value < rival.value;
  return isAhead ? "win" : "lose";
}

/** 도전장을 받고 깼다 — 가입한 뒤에 쓸 코드를 적어 둔다 */
export function keepChallenge(code: string): void {
  try {
    localStorage.setItem(CHALLENGE_KEY, code);
  } catch {
    // 저장을 막아 둔 브라우저 — 선물만 못 받는다
  }
}

/** 적어 둔 코드(없으면 undefined) */
export function keptChallenge(): string | undefined {
  try {
    const raw = localStorage.getItem(CHALLENGE_KEY);
    return validChallengeCode(raw);
  } catch {
    return undefined;
  }
}

/** 다 썼다 */
export function dropChallenge(): void {
  try {
    localStorage.removeItem(CHALLENGE_KEY);
  } catch {
    // 저장을 막아 둔 브라우저 — 지울 것도 없다
  }
}
