import { useCallback, useEffect, useRef, useState } from "react";

import { refreshApi } from "@/lib/api/refresh";
import { tokenStore } from "@/lib/auth/token-store";
import { judgeStanding, pickTarget } from "@/lib/compete";
import type { Standing, Target } from "@/lib/compete";
import type { PlayOutcome } from "@/lib/play-session";
import type { MyRank, Ranking } from "@/types";

interface RivalsTarget {
  slug: string;
  previewToken?: string;
}

interface Rivals {
  /** 이번 주 랭킹(못 받았으면 null) */
  ranking: Ranking | null;
  /** 시작 화면에 걸 넘을 기록(랭킹이 없거나 못 받았으면 null) */
  target: Target | null;
  /** 방금 깬 판 뒤의 이번 주 내 자리(회원만. 아직 묻는 중이거나 순위가 없으면 null) */
  standing: Standing | null;
  /** 판이 서버에 남은 뒤 부른다 — 회원이면 내 순위를 다시 물어 판 전과 견준다 */
  settle(outcome: PlayOutcome): void;
  /** 새 판을 시작한다 — 앞 판의 자리를 걷는다 */
  clear(): void;
}

/**
 * 남과의 경쟁에 쓰는 서버 값: 이번 주 랭킹(공개)과 내 순위(회원). 틀이 열릴 때 한 번 묻고, 판을 깰 때마다 내 순위를 다시 묻는다.
 * 못 받으면 그 줄들만 없다 — 게임과 보상은 그대로 간다. 순위·이름·남의 기록은 서버가 준 것만 쓴다
 */
export function useRivals({ slug, previewToken }: RivalsTarget): Rivals {
  const [ranking, setRanking] = useState<Ranking | null>(null);
  // undefined = 묻지 못했다(손님이거나 실패) — 그러면 "넘었다"고 말하지 않는다
  const [mine, setMine] = useState<MyRank | undefined>(undefined);
  const [standing, setStanding] = useState<Standing | null>(null);
  const mineRef = useRef<MyRank | undefined>(undefined);
  /** 몇 번째 판의 답인가 — 다시 하기를 누른 뒤에 온 앞 판의 답은 버린다 */
  const roundRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const keepMine = (got: MyRank) => {
      if (cancelled) return;
      mineRef.current = got;
      setMine(got);
    };
    refreshApi
      .ranking({ slug, previewToken })
      .then((got) => {
        if (!cancelled) setRanking(got);
      })
      .catch(() => {});
    if (tokenStore.getAccessToken() !== null) {
      refreshApi
        .myRank({ slug, previewToken })
        .then(keepMine)
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      roundRef.current += 1;
    };
  }, [slug, previewToken]);

  const settle = useCallback(
    (outcome: PlayOutcome) => {
      const isSaved = outcome.status === "rewarded" || outcome.status === "repeat";
      if (!outcome.isMember || !isSaved) return;
      const round = roundRef.current;
      const before = mineRef.current;
      refreshApi
        .myRank({ slug, previewToken })
        .then((after) => {
          // 늦게 온 답도 다음 판의 "판 전 순위"로는 쓴다 — 화면에만 올리지 않는다
          mineRef.current = after;
          if (round !== roundRef.current) return;
          const judged = judgeStanding(before, after);
          setMine(after);
          setStanding(judged);
        })
        .catch(() => {});
    },
    [slug, previewToken],
  );

  const clear = useCallback(() => {
    roundRef.current += 1;
    setStanding(null);
  }, []);

  const target = pickTarget(mine, ranking);
  return { ranking, target, standing, settle, clear };
}
