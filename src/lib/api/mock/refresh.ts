import type { RefreshApi } from "../refresh";

/** 로컬 개발·테스트 대역: 잠긴 옷 세 벌, 판마다 첫 판 보상(10포인트 + 덤 5포인트). 아무것도 남기지 않는다 */
export function createMockRefreshApi(): RefreshApi {
  let balance = 0;
  const owned: string[] = [];
  const me = () => ({
    points: { balance, earnedTotal: balance, spentTotal: 0 },
    owned,
    name: "쉬는 사람 0000",
    clearedToday: [],
  });
  return {
    async locks() {
      return [
        { item: "board", source: "틈", price: 150 },
        { item: "glass_heart", source: "틈", price: 100 },
        { item: "bouquet", source: "틈", price: 100 },
      ];
    },
    me: async () => me(),
    startPlay: async () => "mock-play",
    async clearPlay() {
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
    ranking: async () => ({ eventId: "mock", week: "2026W01", kind: "seconds", rows: [] }),
    myRank: async () => ({ eventId: "mock", week: "2026W01", kind: "seconds" }),
  };
}
