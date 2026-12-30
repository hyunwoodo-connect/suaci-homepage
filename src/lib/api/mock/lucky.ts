import type { LuckyPrize, MyLucky } from "@/types";

import type { RefreshApi } from "../refresh";

type LuckyApi = Pick<
  RefreshApi,
  "luckyBoard" | "lucky" | "pull" | "goChest" | "openChest" | "myIsland" | "island" | "dig"
>;

const DAY = "20260101";
/** 돌릴 때마다 차례로 나오는 것 — 등급마다의 모습을 로컬에서 본다 */
const PRIZES: readonly LuckyPrize[] = [
  { tier: "rare", kind: "item", item: "nightcap" },
  { tier: "points", kind: "points", points: 30 },
  { tier: "epic", kind: "item", item: "moon_cape" },
  { tier: "legend", kind: "item", item: "star_whale" },
];

/** 로컬 개발·테스트 대역: 세 판을 다 깬 것으로 두고 상자와 뽑기를 바로 만져 본다(새로 고치면 처음으로) */
export function createMockLucky(): LuckyApi {
  let turn = 0;
  let mine: MyLucky = {
    balance: 500,
    tickets: 1,
    untilLegend: 50,
    stamps: 3,
    cleared: [],
    chest: { state: "ready", kstDay: DAY, tier: "rare", floor: "points", goes: 0, canGo: true },
    digsLeft: 3,
    dug: [],
  };
  const draw = () => PRIZES[turn++ % PRIZES.length];
  return {
    luckyBoard: async () => ({
      kstDay: DAY,
      quest: [],
      odds: { points: 60, rare: 28, epic: 10, legend: 2 },
      cost: 100,
      pity: 50,
      goUp: 60,
      goMax: 2,
      stampsFull: 7,
      digsPerDay: 3,
    }),
    lucky: async () => mine,
    async pull(_key, pay) {
      const isTicket = pay === "ticket";
      mine = {
        ...mine,
        balance: mine.balance - (isTicket ? 0 : 100),
        tickets: mine.tickets - (isTicket ? 1 : 0),
        untilLegend: mine.untilLegend - 1,
      };
      return { prize: draw(), mine };
    },
    async goChest(kstDay, goes) {
      const chest = {
        state: "ready",
        kstDay,
        tier: "epic",
        floor: "points",
        goes: goes + 1,
      } as const;
      mine = { ...mine, chest: { ...chest, canGo: goes + 1 < 2 } };
      return mine;
    },
    async openChest(kstDay) {
      const prize = draw();
      const chest = { ...mine.chest, state: "open", kstDay, canGo: false, prize } as const;
      mine = { ...mine, stamps: mine.stamps + 1, chest };
      return { prize, mine };
    },
    myIsland: async () => "0000000000",
    island: async (code) => ({ code, name: "라임한조각", records: [] }),
    async dig(code, spot) {
      const spots: LuckyPrize[] = [
        { tier: "points", kind: "points", points: 10 },
        { tier: "epic", kind: "ticket", tickets: 1 },
        { tier: "rare", kind: "points", points: 30 },
      ];
      mine = { ...mine, digsLeft: mine.digsLeft - 1, dug: [...mine.dug, code] };
      return { spot, spots, prize: spots[spot], mine };
    },
  };
}
