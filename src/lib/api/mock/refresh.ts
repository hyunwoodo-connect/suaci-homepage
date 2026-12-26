import type { RefreshApi } from "../refresh";

/** 로컬 개발·테스트 대역: 잠긴 옷(게임마다 한 벌), 판마다 첫 판 보상(10포인트 + 덤 5포인트). 아무것도 남기지 않는다 */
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
        { item: "campfire", source: "불멍 준비", price: 100 },
        { item: "paper_plane", source: "연차 냈어요", price: 100 },
        { item: "yarn", source: "꼬인 하루", price: 100 },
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
