import type { MyRank, Ranking } from "@/types";

import type { RefreshApi } from "../refresh";
import { createMockLucky } from "./lucky";

/** 대역 랭킹에 늘 있는 사람들(빠른 순) — 끝 화면의 "넘었어요"·"○○님까지"를 로컬에서 볼 수 있게 */
const RIVALS = [
  { name: "쉬는 사람 0412", value: 18.2 },
  { name: "라임한조각", value: 28.5 },
  { name: "쉬는 사람 7731", value: 41 },
  { name: "느긋", value: 65.3 },
  { name: "쉬는 사람 2090", value: 120 },
] as const;
const WEEK = { eventId: "mock", week: "2026W01", kind: "seconds" } as const;

/**
 * 로컬 개발·테스트 대역: 잠긴 옷(게임마다 한 벌), 판마다 첫 판 보상(10포인트 + 덤 5포인트), 다섯 사람이 있는 주간 랭킹.
 * 회원으로 깬 판의 가장 빠른 시간만 이 탭에 들고 있다가 내 순위로 답한다(새로 고치면 사라진다)
 */
export function createMockRefreshApi(): RefreshApi {
  let balance = 0;
  let mine: number | undefined;
  const owned: string[] = [];
  const me = () => ({
    points: { balance, earnedTotal: balance, spentTotal: 0 },
    owned,
    name: "쉬는 사람 0000",
    clearedToday: [],
  });
  return {
    async locks() {
      return {
        items: [
          { item: "board", source: "틈", price: 150 },
          { item: "glass_heart", source: "산책 갈 사람?", price: 100 },
          { item: "bouquet", source: "퇴근할게요", price: 100 },
          { item: "calendar", source: "월요일 건너뛰기", price: 100 },
          { item: "moon", source: "5분만 더", price: 100 },
          { item: "ice_cream", source: "한 스쿱 더", price: 100 },
          { item: "lime_slice", source: "라임이 될 때까지", price: 100 },
          { item: "sticky", source: "할 일 다 부숴", price: 100 },
          { item: "coin", source: "월급 사수", price: 100 },
          { item: "paper_ball", source: "구겨서 던져", price: 100 },
          { item: "bubble", source: "뽁뽁이", price: 100 },
          { item: "chat", source: "방해 금지", price: 100 },
          { item: "recycle", source: "버릴 건 버려", price: 100 },
          { item: "paper_plane", source: "연차 냈어요", price: 100 },
          { item: "yarn", source: "꼬인 하루", price: 100 },
        ],
      };
    },
    me: async () => me(),
    startPlay: async () => "mock-play",
    async clearPlay(_playId, seconds, asMember) {
      if (asMember) mine = Math.min(mine ?? seconds, seconds);
      balance += 15;
      const boxes = [{ kind: "points" as const, points: 5 }];
      return { first: true, reward: { points: 10, boxes }, balance };
    },
    claim: async () => ({ plays: 0, points: 0, items: [], balance }),
    saveLook: async () => {},
    setNickname: async (nickname) => ({
      nickname: nickname ?? undefined,
      name: nickname ?? me().name,
    }),
    async buy(item) {
      owned.push(item);
      return { item, price: 0, balance, owned };
    },
    ranking: async () => mockRanking(),
    myRank: async () => mockMyRank(mine),
    ...createMockLucky(),
  };
}

/* ─── 내부 ─────────────────────────── */

function mockRanking(): Ranking {
  const rows = RIVALS.map((rival, i) => ({ ...rival, rank: i + 1, achievedAt: 0 }));
  return { ...WEEK, rows };
}

// 내 기록이 대역 사람들 사이 어디에 서는지(같은 값이면 먼저 있던 사람이 위)
function mockMyRank(mine: number | undefined): MyRank {
  if (mine === undefined) return WEEK;
  const ahead = RIVALS.filter((rival) => rival.value <= mine).length;
  const rank = ahead + 1;
  const view: MyRank = { ...WEEK, value: mine, rank };
  if (ahead > 0) view.above = { ...RIVALS[ahead - 1], rank: ahead };
  if (ahead < RIVALS.length) view.below = { ...RIVALS[ahead], rank: rank + 1 };
  return view;
}
