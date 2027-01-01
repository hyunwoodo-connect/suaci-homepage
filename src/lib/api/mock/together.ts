import type { Challenge, Today } from "@/types";

import type { TogetherApi } from "../together";

const DAY_MS = 24 * 60 * 60 * 1000;
const ROWS: Today["rows"] = [
  {
    rank: 1,
    name: "라임한조각",
    value: 41.3,
    achievedAt: 0,
    look: { top: "#ffffff", hair: "hair_bob", body: "a" },
  },
  { rank: 2, name: "쉬는 사람 7731", value: 48, achievedAt: 0, look: { body: "b" } },
  { rank: 3, name: "느긋", value: 65.3, achievedAt: 0 },
];

const CHALLENGE: Challenge = {
  code: "0000000000",
  slug: "claw",
  title: "인형 뽑기",
  name: "라임한조각",
  kind: "seconds",
  value: 43.2,
};

/** 로컬 개발·테스트 대역: 세 사람이 오른 오늘의 한 판과, 어느 코드로 열어도 나오는 도전장 하나 */
export function createMockTogetherApi(): TogetherApi {
  return {
    async today() {
      return {
        kstDay: "20260101",
        endsAt: Date.now() + DAY_MS / 3,
        game: { eventId: "claw01", slug: "claw", title: "인형 뽑기", rank: "seconds" },
        rows: ROWS,
        champion: {
          name: "라임한조각",
          value: 52.1,
          title: "양말 한 짝 어디 갔어",
          kind: "seconds",
        },
      };
    },
    myToday: async () => ({
      eventId: "claw01",
      week: "20260101",
      kind: "seconds",
      value: 70.1,
      rank: 4,
      above: { rank: 3, name: "느긋", value: 65.3 },
    }),
    send: async () => CHALLENGE.code,
    challenge: async (code) => ({ ...CHALLENGE, code }),
    accept: async () => 1,
  };
}
