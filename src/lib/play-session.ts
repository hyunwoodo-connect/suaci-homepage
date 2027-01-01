// 한 놀거리에서 이어지는 판들. 게임 틀이 '시작'·'다시 하기'마다 판을 열고(서버가 그때부터 시간을 잰다), 깼다고 알리면 서버가 보상을 정한다 —
// 하루 첫 판이면 포인트와 박스, 아니면 보상 없이 기록만. 서버에 닿지 못해도 게임은 그대로 가고 결과만 '남기지 못했다'로 돌려준다

import type { RefreshApi } from "@/lib/api/refresh";
import { ApiClientError } from "@/lib/api/errors";
import type { BoxPrize } from "@/types";

/** 깬 뒤 화면에 보일 결과 */
export interface PlayOutcome {
  /** rewarded: 오늘 첫 판(보상) · repeat: 오늘은 이미 받음 · rejected: 서버가 기록을 받지 않음 · failed: 서버에 닿지 못함 */
  status: "rewarded" | "repeat" | "rejected" | "failed";
  /** 늘 주는 포인트(보상이 없으면 0) */
  points: number;
  /** 박스의 속(열어 보일 순서) */
  prizes: readonly BoxPrize[];
  /** 회원이면 받은 뒤의 잔액 */
  balance?: number;
  /** 회원의 판이었나(손님이면 로그인하라고 알린다) */
  isMember: boolean;
  /** 서버에 남은 판의 번호 — 이 기록으로 도전장을 만든다(남지 않은 판이면 없다) */
  playId?: string;
}

/** 놀거리 하나의 판을 열고 닫는 것 */
export interface PlaySession {
  /** 판을 연다(시작·다시 하기). 앞의 판은 버린다 */
  begin(): void;
  /** 깼다(게임이 잰 초와, 점수로 겨루는 게임이면 점수). 판을 열지 못했어도 던지지 않는다 */
  clear(seconds: number, score?: number, penalty?: number): Promise<PlayOutcome>;
}

interface PlaySessionDeps {
  api: Pick<RefreshApi, "startPlay" | "clearPlay">;
  slug: string;
  /** 이 놀거리의 게임 코드(activityId) — 서버가 판에 남긴다 */
  activityId?: string;
  previewToken?: string;
  /** 지금 로그인해 있나(판을 열 때마다 본다) */
  isMember(): boolean;
}

/** 서버가 기록을 받지 않을 때의 코드(너무 빨리 깼다 등) */
const REJECTED = "PLAY_RESULT_REJECTED";

/** 서버가 잠깐 답하지 못했을 때 다시 보내기까지(ms). 같은 판을 두 번 알려도 서버는 처음 답을 그대로 준다 */
const RETRY_MS = [1000, 3000] as const;

/** 이만큼 답이 없으면 못 닿은 것으로 본다(ms) */
const GIVE_UP_MS = 10_000;

/** 놀거리 하나의 판 묶음을 만든다 */
export function createPlaySession({
  api,
  slug,
  activityId,
  previewToken,
  isMember,
}: PlaySessionDeps): PlaySession {
  let open: { playId: Promise<string>; asMember: boolean } | null = null;

  return {
    begin() {
      const asMember = isMember();
      const start = () => api.startPlay({ slug, previewToken, game: activityId }, asMember);
      const playId = withRetry(start);
      // 여는 데 실패한 것은 clear 가 읽는다 — 여기서 잡지 않으면 처리되지 않은 거절로 남는다
      playId.catch(() => {});
      open = { playId, asMember };
    },
    async clear(seconds, score, penalty) {
      const play = open;
      const base = { points: 0, prizes: [], isMember: play?.asMember ?? isMember() };
      if (!play) return { ...base, status: "failed" };
      try {
        const playId = await play.playId;
        const report = () => api.clearPlay(playId, seconds, play.asMember, score, penalty);
        const cleared = await withRetry(report);
        const saved = { ...base, playId };
        if (!cleared.first || !cleared.reward) return { ...saved, status: "repeat" };
        const { points, boxes } = cleared.reward;
        return { ...saved, status: "rewarded", points, prizes: boxes, balance: cleared.balance };
      } catch (err) {
        const isRejected = err instanceof ApiClientError && err.code === REJECTED;
        return { ...base, status: isRejected ? "rejected" : "failed" };
      }
    },
  };
}

/* ─── 내부 ─────────────────────────── */

// 서버에 닿지 못했거나 서버가 넘어진 것만 다시 보낸다 — 서버가 안 된다고 답한 것은 그대로 던진다
async function withRetry<T>(send: () => Promise<T>): Promise<T> {
  for (const wait of RETRY_MS) {
    try {
      return await within(send);
    } catch (err) {
      if (err instanceof ApiClientError && err.status < 500) throw err;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  return within(send);
}

// 답도 오류도 오지 않으면 끊긴 것으로 친다
async function within<T>(send: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("PLAY_NO_ANSWER")), GIVE_UP_MS);
  });
  try {
    const job = send();
    return await Promise.race([job, late]);
  } finally {
    clearTimeout(timer);
  }
}
